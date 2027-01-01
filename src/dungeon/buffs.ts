import { wizardBalance } from './balance.ts';
import { rogueRules } from './rogue.ts';
import { abilityCost, abilities, abilityBuffEndsAt, activeSet, beastmasterActive, criticalMultiplier, extendedDuration, overloadValues, type Progress } from './progression.ts';
import { buffs, buffDescription, type Buff } from './expeditions.ts';
import { wispBalance } from './wisps.ts';
import { comboWindow, recipes } from './runes.ts';
import { equippedBonuses, setBalance } from './equipment.ts';

export type BuffIndicator = {name:string; icon:string; effect:string; until?:number; duration?:number; stacks?:number};
export function characterBuffs(p:Progress, now:number): BuffIndicator[] {
  const result:BuffIndicator[] = [];
  function timed(name:string,icon:string,effect:string,until:number|undefined,duration:number,stacks?:number) {
    if (until && until>now) result.push({name,icon,effect,until,duration,stacks});
  }
  for (const key of ['attributes','fury'] as const) {
    const until = p.wisps[key];
    if (!until) continue;
    const attributes = key === 'attributes';
    const base = attributes ? wispBalance.attributeDuration : wispBalance.furyDuration;
    timed(attributes ? 'Attribute Wisp' : 'Wisp of Fury','✦',attributes ? '+'+wispBalance.attributeBonus+' to all attributes' : '×'+wispBalance.furyMultiplier+' manual damage',until,until-(p.wispStarts?.[key] ?? until-base));
  }
  for (const id of Object.keys(p.expeditionBuffs ?? {}) as Buff[]) {
    const until = p.expeditionBuffs![id]!;
    timed(buffs[id][0],'🧭',buffDescription(id),until,until-(p.expeditionBuffStarts?.[id] ?? until-buffs[id][2]*60000));
  }
  timed('Enrage',abilities.enrage.icon,'×'+(1+(p.enragePower ?? 1))+' tap damage',p.enrageUntil,p.buffStarted?.enrage !== undefined ? p.enrageUntil-p.buffStarted.enrage : extendedDuration(p,10000));
  timed('Keen Edge',abilities.keenEdge.icon,'+'+(10*(p.keenPower ?? 1))+'% crit chance',p.keenEdgeUntil,p.buffStarted?.keenEdge !== undefined ? p.keenEdgeUntil-p.buffStarted.keenEdge : extendedDuration(p,10000));
  timed('Rage Surge',abilities.rageSurge.icon,'Regenerate '+(10*(p.surgePower ?? 1))+'% maximum rage per second',abilityBuffEndsAt(p,'rageSurge'),p.buffStarted?.rageSurge !== undefined ? abilityBuffEndsAt(p,'rageSurge')-p.buffStarted.rageSurge : extendedDuration(p,5)*1000);
  timed('Slice and Dice',abilities.slice.icon,'+'+rogueRules.sliceSpeed*(p.slicePower??1)+'% auto speed',p.sliceUntil,(p.sliceUntil ?? 0)-(p.sliceStart ?? 0));
  timed('Relentless Strikes',abilities.relentless.icon,'Restore up to '+rogueRules.refund*(p.relentlessPower??1)+' Energy on Mark consumption (max 80% of cast cost)',p.relentlessUntil,rogueRules.refundMs);
  timed('Adrenaline Rush',abilities.adrenaline.icon,'×'+(1+(rogueRules.rushMultiplier-1)*(p.adrenalinePower??1))+' Energy regeneration',p.adrenalineUntil,rogueRules.rushMs);
  if (p.coldBloodReady) result.push({name:'Cold Blood',icon:abilities.coldBlood.icon,effect:'Next damaging Rogue ability is a guaranteed critical strike.',stacks:1});
  timed('Calm Mind',abilities.calmMind.icon,'50% lower mana costs',p.calmUntil,p.calmStart!==undefined?(p.calmUntil??0)-p.calmStart:wizardBalance.calmDuration);
  timed('Arcane Attunement',abilities.attunement.icon,'+'+(10*(p.attunement?.powers?.reduce((sum,v)=>sum+v,0)??p.attunement?.stacks??0))+'% tap damage',p.attunement?.until,10000,p.attunement?.stacks);
  const overload = overloadValues(p,now);
  timed('Arcane Overload',abilities.overload.icon,abilityCost(p,'overload',now)+' mana · '+overload.multiplier+'× damage',p.overload?.until,10000,overload.stacks);
  if (p.flurryStacks) timed('Flurry','⚔','+'+(p.flurryStacks*(equippedBonuses(p.gear).effects.flurry ?? 0)*recipes.flurry.value)+'% manual damage',p.manualAt+comboWindow,comboWindow,p.flurryStacks);
  if (beastmasterActive(p,now)) result.push({name:'Beastmaster',icon:'🐾',effect:'×'+setBalance.idleDamage+' idle damage'});
  if (activeSet(p)==='duelist' && p.critStreak) result.push({name:'Duelist',icon:'⚔',effect:'×'+criticalMultiplier(p,p.critStreak,now)+' critical damage',stacks:p.critStreak});
  return result;
}
