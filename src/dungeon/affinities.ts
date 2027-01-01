export const damageTypes = {
  sharp: ['Physical', '⚔'], crushing: ['Physical', '⚒'], holy: ['Magical', '✧'],
  arcane: ['Magical', '◇'], nature: ['Magical', '♧'], shadow: ['Magical', '☾'],
  fire: ['Magical', '♨'], frost: ['Magical', '❄'],
} as const;
export type DamageType = keyof typeof damageTypes;
export type Status = 'bleed' | 'poison' | 'burn';
export const familiarTypes = { rat:'sharp', wisp:'holy', golem:'crushing', treant:'nature',
  skeleton:'frost', fae:'arcane', demon:'shadow', dragon:'fire' } as const satisfies Record<string,DamageType>;
export const classAffinities = {
  warrior:{resource:'rage', primary:'crushing', bond:'golem'}, deathKnight:{resource:'rage', primary:'sharp', bond:'skeleton'}, paladin:{resource:'rage', primary:'crushing', bond:'wisp'},
  wizard:{resource:'mana', primary:'arcane', bond:'fae'}, druid:{resource:'mana', primary:'nature', bond:'treant'}, warlock:{resource:'mana', primary:'shadow', bond:'demon'},
  rogue:{resource:'energy', primary:'sharp', bond:'rat'}, monk:{resource:'energy', primary:'crushing', bond:'dragon'}, hunter:{resource:'energy', primary:'sharp', bond:'all'},
} as const satisfies Record<string,{resource:'rage'|'mana'|'energy'; primary:DamageType|'adaptive'; bond:keyof typeof familiarTypes|'all'}>;

type Profile = { weak: readonly DamageType[]; resistant: readonly DamageType[] };
const neutral: Profile = { weak:[], resistant:[] };
const regions: Record<string,Profile> = {
  'forgotten-shrine': { weak:['holy'], resistant:[] },
  'abandoned-mines': { weak:['crushing'], resistant:['sharp'] },
  deepwood: { weak:['sharp'], resistant:['crushing'] },
  'forgotten-graveyard': { weak:['holy','crushing'], resistant:['sharp'] },
  'arcane-sanctum': { weak:['arcane'], resistant:[] },
  'hollow-keep': { weak:['holy'], resistant:['shadow'] },
  'ember-rift': { weak:['frost'], resistant:['fire'] },
};
const immunities: Record<string,readonly Status[]> = {
  Skeleton:['bleed','poison'], 'Skeleton King':['bleed','poison'], 'Restless Spirit':['bleed','poison'],
  'Stone Sentinel':['bleed','poison'], 'Granite Colossus':['bleed','poison'],
  'Heart of Flame':['burn'], 'Magma Giant':['burn'],
};
export const regionAffinity = (id:string) => regions[id.replace(/(?:-\d+)+$/,'')] ?? neutral;
export const statusImmunities = (enemy:string): readonly Status[] => immunities[enemy.replace(/^Alpha /,'')] ?? [];
export function affinityPercent(profile:Profile, type:DamageType) {
  return profile.weak.includes(type) ? 200 : profile.resistant.includes(type) ? 50 : 100;
}
export function typedDamage(amount:bigint, profile:Profile, type:DamageType) {
  const percent = affinityPercent(profile,type);
  return percent === 100 ? amount : percent === 200 ? amount * 2n : (amount + 1n) / 2n;
}
