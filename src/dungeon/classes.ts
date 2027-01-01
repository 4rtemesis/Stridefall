import type { Progress, PlayableClass } from './progression.ts';
import { prestigeLevel, type Echoes } from './balance.ts';
export const classes = {
  warrior:{level:0,icon:'🛡',resource:'Rage',description:'Build Rage with weapon hits and spend it on powerful attacks.'},
  wizard:{level:1,icon:'🧙',resource:'Mana',description:'Weave elemental spells, stack Freeze and ignite Burn.'},
  rogue:{level:2,icon:'🗡',resource:'Energy',description:'Mark enemies and spend regenerating Energy on precise finishers.'},
} as const;
export const playableClasses = Object.keys(classes) as PlayableClass[];
export function classAvailable(p:Pick<Progress,'wizardUnlocked'|'rogueUnlocked'>,id:PlayableClass,bank:Echoes) {
  return prestigeLevel(bank)>=classes[id].level || (id==='wizard' && !!p.wizardUnlocked) || (id==='rogue' && !!p.rogueUnlocked);
}
