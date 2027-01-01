export const rogueRules = {ambushHp:90,markedMultiplier:2,shivStacks:2,sliceSpeed:50,sliceMs:15000,refund:20,refundMs:10000,reapplications:3,rushMs:15000,rushMultiplier:2};
export const rogueAbilities = {
  sinister:{icon:'🗡',name:'Sinister Strike',level:1,cost:20,cooldown:0,multiplier:10,description:'Deal 10× tap damage and Mark the enemy.'},
  eviscerate:{icon:'⚔',name:'Eviscerate',level:3,cost:40,cooldown:0,multiplier:30,description:'Deal 30× tap damage, or consume Mark for double damage.'},
  shiv:{icon:'☠',name:'Shiv',level:8,cost:30,cooldown:0,multiplier:5,description:'Deal 5× tap damage and apply 2 Poison stacks. Consume Mark to apply 4.'},
  slice:{icon:'⚔',name:'Slice and Dice',level:12,cost:30,cooldown:0,multiplier:0,description:'+50% auto speed for 15s. Consume Mark for a 30s duration.'},
  ambush:{icon:'🥷',name:'Ambush',level:16,cost:50,cooldown:0,multiplier:100,description:'Deal 100× tap damage and Mark an enemy at 90% HP or higher.'},
  coldBlood:{icon:'❄',name:'Cold Blood',level:25,cost:0,cooldown:60,multiplier:0,description:'Your next damaging Rogue ability critically strikes.'},
  relentless:{icon:'↻',name:'Relentless Strikes',level:35,cost:20,cooldown:30,multiplier:0,description:'Restore 20 Energy each time you consume Mark for 10s.'},
  deathMark:{icon:'🎯',name:'Death Mark',level:45,cost:40,cooldown:60,multiplier:0,description:'Mark the enemy and restore its Mark after the next three consumptions.'},
  adrenaline:{icon:'⚡',name:'Adrenaline Rush',level:55,cost:0,cooldown:120,multiplier:0,description:'Double Energy regeneration for 15s.'},
} as const;
export type RogueAbility = keyof typeof rogueAbilities;
export const isRogueAbility = (id:unknown):id is RogueAbility => typeof id==='string' && Object.hasOwn(rogueAbilities,id);
export const consumesMark = (id:RogueAbility) => id==='eviscerate'||id==='shiv'||id==='slice';
