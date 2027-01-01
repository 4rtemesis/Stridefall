import { enchantingLevel, scrapIncome } from './equipment.ts';
import { runEarnings } from './echoes.ts';
import { accessLevel, scrapReward } from './balance.ts';
import type { FamiliarId } from './familiars.ts';
import type { Progress } from './progression.ts';
import { colors, type Color } from './runes.ts';

export const expeditionLevel = 5;
export const expeditionsUnlocked = (gear?: Progress['gear']) => !!gear?.retainedExpeditions || accessLevel(gear)>=expeditionLevel;
const rewardAvailable = (p:Progress,kind:Reward['kind']) =>
  (kind !== 'dust' && kind !== 'shards') || accessLevel(p.gear)>=enchantingLevel;
export const traits = ['Strength', 'Agility', 'Intellect', 'Perception', 'Endurance'] as const;
export type Trait = (typeof traits)[number];
type Attributes = Partial<Record<Trait, number>>;
export const natural: Record<FamiliarId, [number, number, number, number, number]> = {
  rat: [1, 5, 1, 4, 1],
  wisp: [0, 3, 5, 4, 1],
  golem: [5, 0, 1, 0, 5],
  treant: [3, 0, 3, 3, 5],
  skeleton: [3, 3, 1, 1, 5],
  fae: [1, 4, 4, 4, 2],
  demon: [3, 2, 4, 2, 4],
  dragon: [5, 2, 2, 2, 4],
};
export const expeditionRules = {
  pointRanks: 30,
  cap: 10,
  damagePercent: 5,
  failureShare: 0.25,
  xpBase: 120,
  xpLinear: 60,
  xpQuadratic: 24,
  teamLimit: 3,
  slots: 3,
  activeLimit: 3,
  refreshMinutes: [5, 30, 120],
  tiers: [[10, 20, 30], [60, 120, 240], [480, 720, 1440]],
  durations: [10, 20, 30, 60, 120, 240, 480, 720, 1440],
  multipliers: [1, 1.8, 2.5, 4.5, 8, 15, 28, 40, 75],
  difficulty: ['Easy', 'Standard', 'Hard'],
  requirements: [4, 7, 11],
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
// Asterisks mark prose clues, not explicit attribute labels.
const templates: [string, string, Trait[], Reward['kind']][] = [
  ['The stranded caravan', 'A wagon has overturned near Forest Path. **Shift the wreckage** and **weather the storm** to recover the merchant’s cargo.', ['Strength', 'Endurance'], 'essence'],
  ['Smuggler’s cove', 'A cache lies along a narrow shore. **Slip past the watch** and **spot the concealed entrance** before the tide rises.', ['Agility', 'Perception'], 'scraps'],
  ['The forgotten vault', 'Beneath the Forgotten Shrine a sealed treasury awaits. **Unravel its secrets** and find the hidden mechanism.', ['Intellect'], 'dust'],
  ['The fractured leyline', 'Recover aether where the old magic has fractured. **Interpret the markings** and **resist the unstable energy**.', ['Intellect', 'Endurance'], 'aether'],
  ['Tracks in the snow', 'A lost supply satchel trails through the mountains. **Follow faint tracks** and **navigate the icy ledges**.', ['Perception', 'Agility'], 'xp'],
  ['Sunken ruins', 'A mosaic holds the key to a submerged chamber. **Solve its riddle** and **notice the pressure plates**.', ['Intellect', 'Perception'], 'dust'],
  ['The abandoned mine', 'Ore remains behind a collapsed shaft. **Clear the rubble** to recover it.', ['Strength'], 'scraps'],
  ['Road beyond the map', 'Scout a narrow mountain pass and **trace the hidden trail** while **braving the thin air**.', ['Perception', 'Endurance'], 'shards'],
  ['Shrine of echoes', 'An ancient ritual offers a blessing to those who **interpret its symbols**.', ['Intellect'], 'buff'],
  ['Moonlit vigil', 'The Deepwood’s nocturnal creatures conceal a gift. **Approach unseen** and return before dawn.', ['Agility'], 'buff'],
  ['Storm beacon', 'A ruined tower’s lens must be restored. **Scale the broken stair** and **repair the strange mechanism**.', ['Agility', 'Intellect'], 'buff'],
  ['Through the Ember Rift', 'Crystals lie beyond a blocked passage. **Endure the heat** and **move the fallen stone**.', ['Endurance', 'Strength'], 'essence'],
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
  provided?: Record<Trait, number>;
  contributions?: Partial<Record<FamiliarId,Record<Trait,number>>>;
  accelerated?: number;
  abandoned?: boolean;
};
export type Board = { serial: number; offers: Mission[]; refill: number[]; jobs: Dispatch[]; roster: Roster; reserved?: number; version?: number };
export const newBoard = (): Board => ({ serial: 0, offers: [], refill: [], jobs: [], roster: {}, version: 2 });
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
    pick(hard ? [0, 1, 2] : [0, 1], random);
  const needs: Attributes = {};
  for (const key of keys) needs[key] = rules.requirements[difficulty] + pick([-1, 0, 1], random);
  const minutes = pick(rules.tiers[slot], random);
  const scale = rules.multipliers[rules.durations.indexOf(minutes)] * (difficulty + 1);
  const xp = Math.round(rules.baseXP * scale);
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
    deadline: now + rules.refreshMinutes[slot] * minute,
  };
}
export function refresh(p: Progress, now: number, random = Math.random): Progress {
  if (!expeditionsUnlocked(p.gear)) return p;
  const old = p.expeditions ?? newBoard();
  const board = { ...old, offers: [...old.offers], refill: [...old.refill] };
  let changed = !p.expeditions;
  for (let slot = 0; slot < rules.slots; slot++) {
    const period = rules.refreshMinutes[slot] * minute;
    const due = board.refill[slot];
    const existing = board.offers.find(m => m.slot === slot);
    if (due !== undefined && due > now && (!existing || (rewardAvailable(p,existing.reward.kind) && (existing.deadline > now || existing.id === board.reserved)))) continue;
    if (existing?.id === board.reserved && existing) {
      if (due === undefined || due <= now) {
        board.refill[slot] = due === undefined ? now + period : due + (Math.floor((now - due) / period) + 1) * period;
        changed = true;
      }
      continue;
    }
    const next = due === undefined ? now + period : due > now ? due : due + (Math.floor((now - due) / period) + 1) * period;
    board.refill[slot] = next;
    board.offers = board.offers.filter(m => m.slot !== slot);
    board.offers.push({...generate(p, board, slot, now, random), deadline:next});
    board.serial++;
    changed = true;
  }
  return changed ? { ...p, expeditions: board } : p;
}
export function reserve(p: Progress, id: number, now: number): Progress {
  const b=p.expeditions;
  if (!b || b.reserved !== undefined || !b.offers.some(m=>m.id===id && m.deadline>now)) return p;
  return {...p,expeditions:{...b,reserved:id}};
}
export function release(p: Progress, now: number, random=Math.random): Progress {
  const b=p.expeditions;
  if (!b || b.reserved===undefined) return p;
  // A stale reserved offer is replaced by the current cycle's offer, without resetting its deadline.
  const {reserved: _reserved,...board}=b;
  return refresh({...p,expeditions:board},now,random);
}
export function successChance(m: Mission, roster: Roster, team: FamiliarId[]) {
  const total = teamStats(roster, team);
  return Math.floor(100 * traits.reduce((v, key) => m.needs[key] ? v * Math.min(1, total[key] / m.needs[key]!) : v, 1));
}
export const away = (board: Board | undefined, id: FamiliarId, now: number) =>
  board?.jobs.find((j) => j.start <= now && j.end > now && j.team.includes(id));
export const activeJobs = (board: Board, now:number) => board.jobs.filter(j=>j.end>now);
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
    !b || !m || !rewardAvailable(p,m.reward.kind) ||
    !expeditionsUnlocked(p.gear) || (now >= m.deadline && b.reserved !== id) ||
    activeJobs(b,now).length >= rules.activeLimit ||
    !team.length || team.length > rules.teamLimit || new Set(team).size !== team.length ||
    team.some((f) => !p.familiars[f]?.level || away(b, f, now))
  ) return p;
  const provided = teamStats(b.roster,team);
  const chance = successChance(m, b.roster, team);
  const contributions=Object.fromEntries(team.map(f=>[f,teamStats(b.roster,[f])]));
  const job = {...m, team:[...team], contributions, start:now, end:now+m.minutes*minute, provided, chance,
    success: chance === 100 || random() * 100 < chance};
  const {reserved,...rest}=b;
  return {...p, expeditions:{...rest,...(reserved!==undefined&&reserved!==id?{reserved}:{}),offers:b.offers.filter(o=>o.id!==id),jobs:[...b.jobs,job]}};
}
export function recall(p: Progress,id:number,now:number):Progress {
  const b=p.expeditions;
  if (!b || !b.jobs.some(j=>j.id===id && j.end>now)) return p;
  return {...p,expeditions:{...b,jobs:b.jobs.map(j=>j.id===id ? {...j,end:now,success:false,abandoned:true}:j)}};
}
export function report(job:Dispatch){
  const names=job.team.map(id=>id[0].toUpperCase()+id.slice(1));
  if(job.abandoned) return 'The party was recalled before reaching its objective.';
  if(!job.provided || !job.contributions) return job.success ? names.join(' and ')+' returned with their prize.' : names.join(' and ')+' returned empty-handed.';
  const verbs:Record<Trait,string>={Strength:'overcame physical obstacles',Agility:'navigated the difficult route',Intellect:'unravelled the ancient mysteries',Perception:'spotted concealed dangers and clues',Endurance:'endured the harsh conditions'};
  const keys=traits.filter(k=>job.needs[k]);
  const successes=keys.filter(k=>job.provided![k]>=job.needs[k]!);
  const missing=keys.filter(k=>job.provided![k]<job.needs[k]!);
  const details=successes.map(k=>{
    const best=job.team.reduce((a,b)=>(job.contributions![b]?.[k]??0)>(job.contributions![a]?.[k]??0)?b:a);
    return best[0].toUpperCase()+best.slice(1)+' '+verbs[k]+'.';
  }).join(' ');
  if(job.success) return (details?details+' ':'')+'The companions completed their objective and returned with their prize.';
  return (details?details+' ':'')+(missing.length?'The party struggled with '+missing.map(k=>k.toLowerCase()).join(' and ')+', forcing them to return empty-handed.':'An unforeseen obstacle forced the companions to retreat.');
}
export function acceleration(job:Dispatch, now:number) {
  if (job.minutes<60 || job.end<=now) return 0;
  return Math.max(0,Math.min(30*minute,job.minutes*minute/2-(job.accelerated??0),job.end-now));
}
export function accelerate(p:Progress,id:number,now:number):Progress {
  const b=p.expeditions,job=b?.jobs.find(j=>j.id===id);
  if (!b || !job || accessLevel(p.gear)<enchantingLevel) return p;
  const reduction=acceleration(job,now);
  if (!reduction) return p;
  return {...p,expeditions:{...b,jobs:b.jobs.map(j=>j.id===id ? {...j,end:j.end-reduction,accelerated:(j.accelerated??0)+reduction}:j)}};
}
// Map old trait allocations without losing earned points. Active jobs keep their old
// chance, outcome, requirements, and duration; their legacy report is labeled as such.
export function migrateBoard(b:Board):Board {
  if (b.version===2) return b;
  const roster:Roster={};
  for (const id of Object.keys(b.roster) as FamiliarId[]) {
    const t=b.roster[id]!;
    const old=t.points as Record<string,number>;
    const points:Attributes={};
    const mapping:Record<string,Trait>={Strength:'Strength',Agility:'Agility',Intellect:'Intellect',Stealth:'Perception',Presence:'Endurance'};
    for (const [key,value] of Object.entries(old)) {
      const target=mapping[key];
      if (target) points[target]=Math.min(value,rules.cap-natural[id][traits.indexOf(target)]);
    }
    roster[id]={...t,points};
  }
  const {reserved: _reserved,...rest}=b;
  return {...rest,version:2,roster,offers:[],refill:[]};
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
  return ((m as Dispatch).abandoned ? 0 : success ? m.xp + (m.reward.kind === 'xp' ? m.reward.amount : 0) : m.xp * rules.failureShare) / size;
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
  if (!job.abandoned) for (const f of job.team) roster[f] = award(roster[f], share(job, job.team.length, job.success));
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
