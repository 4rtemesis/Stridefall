export const wisps = {
  essence: { label: 'Essence', color: '#38c8bb', weight: 35 },
  scrap: { label: 'Scrap', color: '#87611a', weight: 25 },
  xp: { label: 'XP', color: '#2462a0', weight: 15 },
  attributes: { label: 'Attributes', color: '#187a79', weight: 12 },
  fury: { label: 'Fury', color: '#a83249', weight: 8 },
  aether: { label: 'Aether', color: '#60479e', weight: 5 },
} as const;
export type Wisp = keyof typeof wisps;
export type WispBuffs = Partial<Record<'attributes' | 'fury', number>>;
export const wispBalance = {
  minSpawn: 150_000, maxSpawn: 210_000, catchMs: 8000,
  attributeBonus: 5, attributeDuration: 300_000,
  furyMultiplier: 50, furyDuration: 15_000,
  essenceSeconds: 300, xpPercent: 10, maxAether: 3, respecCost: 10,
};

const types = Object.keys(wisps) as Wisp[];
const totalWeight = types.reduce((sum, type) => sum + wisps[type].weight, 0);
export function rollWisp(random = Math.random): Wisp {
  let roll = random() * totalWeight;
  for (const type of types) {
    roll -= wisps[type].weight;
    if (roll < 0) return type;
  }
  return types[types.length - 1];
}

export function attributeBonus(buffs: WispBuffs, now: number) {
  return (buffs.attributes ?? 0) > now ? wispBalance.attributeBonus : 0;
}

export function furyMultiplier(buffs: WispBuffs, now: number) {
  return (buffs.fury ?? 0) > now ? wispBalance.furyMultiplier : 1;
}

export function wispDelay(random = Math.random) {
  return wispBalance.minSpawn + random() * (wispBalance.maxSpawn - wispBalance.minSpawn);
}
