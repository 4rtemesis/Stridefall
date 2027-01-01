import type { Progress } from './progression.ts';
import { statusRules, roundRatio } from './balance.ts';

export type StackBuff = { stacks:number; until:number; powers?:number[] };
export type SpellTick = { damage:bigint; at:number; type:'fire'|'arcane' };
export const wizardSpells = {
  fireball: {icon:'🔥', name:'Fireball', level:1, cost:20, multiplier:20, cooldown:0, description:'Deal 20× tap damage as Fire.'},
  frostbolt: {icon:'❄', name:'Frostbolt', level:3, cost:25, multiplier:10, cooldown:0, description:'Deal 10× Frost damage and apply Freeze for 10s. Each stack increases critical damage received by 10%.'},
  arcaneBlast: {icon:'💫', name:'Arcane Blast', level:8, cost:50, multiplier:15, cooldown:0, description:'Deal 15× Arcane damage each second for 5s. Casts overlap.'},
  calmMind: {icon:'🧘', name:'Calm Mind', level:12, cost:0, multiplier:0, cooldown:30, description:'Halve spell mana costs for 8s. Ignores the global cooldown.'},
  fireblast: {icon:'☄', name:'Fireblast', level:16, cost:100, multiplier:100, cooldown:10, description:'Deal 100× Fire damage. Burn deals another 50% over 6s.'},
  frostShard: {icon:'🧊', name:'Frost Shard', level:25, cost:10, multiplier:5, cooldown:0, description:'Deal 5× Frost damage, or 20× against a Frozen enemy.'},
  attunement: {icon:'🔮', name:'Arcane Attunement', level:35, cost:20, multiplier:10, cooldown:0, description:'Deal 10× Arcane damage, then gain +10% tap damage for 10s. Stacks up to 10.'},
  overload: {icon:'⚡', name:'Arcane Overload', level:45, cost:20, multiplier:20, cooldown:0, description:'Consecutive casts double the cost and add 25% base efficiency. Resets after 10s.'},
  ignite: {icon:'🧨', name:'Ignite', level:55, cost:20, multiplier:5, cooldown:6, description:'Deal 5× Fire damage and explode the remaining Burn for double its damage.'},
} as const;

type Spell = keyof typeof wizardSpells;
export function isWizardSpell(action:unknown): action is Spell {
  return typeof action === 'string' && Object.hasOwn(wizardSpells,action);
}
export function wizardDamageType(id:Spell) {
  if (id === 'frostbolt' || id === 'frostShard') return 'frost';
  if (id === 'fireball' || id === 'fireblast' || id === 'ignite') return 'fire';
  return 'arcane';
}
export function activeStacks(buff:StackBuff | undefined, now:number) {
  return buff && buff.until > now ? buff.stacks : 0;
}
export function overloadValues(p:Progress, now:number) {
  const stacks = activeStacks(p.overload,now);
  const cost = 20 * 2 ** stacks;
  return {stacks,cost,multiplier: cost * (1 + stacks / 4)};
}

export function wizardMultiplier(id:Spell, p:Progress, now:number) {
  if (id === 'overload') return overloadValues(p,now).multiplier;
  if (id === 'frostShard' && activeStacks(p.freeze,now)) return 20;
  return wizardSpells[id].multiplier;
}

// All scheduled amounts have already received their source and target modifiers.
export function applySpellEffect(id:Spell, p:Progress, now:number, normal:bigint, burnImmune:boolean, mastery=1) {
  let progress = p;
  let dueBurn = 0n, explosion = 0n;
  const ticks = p.spellTicks ?? [];
  switch (id) {
    case 'arcaneBlast': {
      const wave = Array.from({length:5},(_,i)=>({type:'arcane' as const,damage:normal,at:now+(i+1)*1000}));
      progress = {...p,spellTicks:[...ticks,...wave]};
      break;
    }
    case 'frostbolt':
      progress = {...p,freeze:{stacks:activeStacks(p.freeze,now)+Math.floor(mastery+1e-9),until:now+statusRules.freeze.duration}};
      break;
    case 'attunement': {
      const count=activeStacks(p.attunement,now);
      const powers=[...(count ? p.attunement?.powers??Array.from({length:count},()=>1) : []),mastery].slice(-10);
      progress={...p,attunement:{stacks:powers.length,until:now+10000,...(powers.some(v=>v!==1)?{powers}:{})}};
      break;
    }
    case 'overload':
      progress = {...p,overload:{stacks:activeStacks(p.overload,now)+1,until:now+10000}};
      break;
    case 'ignite':
    case 'fireblast': {
      const remaining = ticks.reduce((sum,t)=>t.type==='fire' && t.at>now ? sum+t.damage : sum,0n);
      const total = roundRatio(normal,2n);
      if (id==='fireblast' && (burnImmune || total<remaining)) break;
      // A due tick can share a timestamp with a spell. Pay it before replacing or consuming Burn.
      dueBurn = ticks.reduce((sum,t)=>t.type==='fire' && t.at<=now ? sum+t.damage : sum,0n);
      const other = ticks.filter(t=>t.type!=='fire');
      if (id==='ignite') {
        explosion += 2n*remaining;
        progress = {...p,spellTicks:other};
      } else {
        const {interval,duration} = statusRules.burn;
        const count = duration / interval, weight = BigInt(count*(count+1)/2);
        let allocated = 0n, cumulative = 0n;
        const burn = Array.from({length:count}, (_, i) => {
          cumulative += BigInt(count-i);
          const amount = roundRatio(total*cumulative,weight);
          const damage = amount-allocated;
          allocated=amount;
          return {type:'fire' as const,damage,at:now+(i+1)*interval};
        });
        progress = {...p,spellTicks:[...other,...burn]};
      }
      break;
    }
  }
  return {progress,explosion,dueBurn};
}
