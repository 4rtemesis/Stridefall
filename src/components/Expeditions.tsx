import { scrapReward } from '../dungeon/balance';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { familiars, type FamiliarId } from '../dungeon/familiars';
import {
  acceleration, activeJobs, award, report,
  away,
  buffs,
  buffDescription,
  expeditionRules as rules,
  minute,
  share,
  teamStats,
  traits,
  unspent,
  xpNeeded,
  type Mission,
  type Reward,
  type Roster,
} from '../dungeon/expeditions';
import { familiarCombatStats, type Progress } from '../dungeon/progression';
import {formatValue} from '../dungeon/format';
import type { ExpeditionAction } from '../dungeon/save';

export function timeLeft(ms: number) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return s >= 3600
    ? Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm'
    : s >= 60
      ? Math.floor(s / 60) + 'm ' + (s % 60) + 's'
      : s + 's';
}
const name = (id: FamiliarId) => familiars.find((f) => f.id === id)!.name;
const reward = (r: Reward) => {
  switch (r.kind) {
    case 'buff':
      return buffs[r.buff][0] + ' · ' + buffDescription(r.buff) + ' · ' + r.amount + ' min';
    case 'essence':
      return 'Essence · ' + r.amount + '% of next infusion price at claim';
    case 'shards':
      return r.amount + ' Stride Shard';
    case 'dust':
      return r.amount + ' ' + r.color + ' dust';
    case 'xp':
      return '+' + r.amount + ' bonus Proficiency XP';
    case 'scraps':
      return scrapReward(r.amount) + ' scraps';
    default:
      return r.amount + ' Aether';
  }
};
function Button({ label, run, disabled = false }: { label: string; run: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={run}
      style={[s.button, disabled && { opacity: 0.5 }]}
    >
      <Text style={s.white}>{label}</Text>
    </Pressable>
  );
}
export function Proficiency({ roster, id }: { roster: Roster; id: FamiliarId }) {
  const t = roster[id],
    rank = t?.rank ?? 0,
    stats = teamStats(roster, [id]);
  return (
    <>
      <Text style={s.strong}>
        Proficiency {rank} · {(t?.xp ?? 0) + ' / ' + xpNeeded(rank) + ' XP'}{' '}
        · {unspent(t)} points
      </Text>
      <Text style={s.muted}>
        +{rules.damagePercent * rank}% DPS
      </Text>
      <Text style={s.muted}>{traits.map((k) => k + ' ' + stats[k]).join(' · ')}</Text>
    </>
  );
}
// Native vector-like line segments: same fixed axes at 10 (individual) and 30 (team).
function Radar({stats,max=10}:{stats:ReturnType<typeof teamStats>;max?:number}){
  const size=172, center=size/2, radius=57;
  const point=(i:number,value:number)=>({x:center+Math.sin(i*2*Math.PI/5)*radius*value/max,y:center-Math.cos(i*2*Math.PI/5)*radius*value/max});
  const line=(a:{x:number;y:number},b:{x:number;y:number},color:string,key:string,width=1)=>{
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    return <View key={key} style={{position:'absolute',left:(a.x+b.x-length)/2,top:(a.y+b.y-width)/2,width:length,height:width,backgroundColor:color,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>;
  };
  return <View style={{alignItems:'center'}} accessibilityLabel={traits.map(k=>k+' '+stats[k]).join(', ')}>
    <View style={{width:size,height:size}}>
      {[.2,.4,.6,.8,1].flatMap((scale,j)=>traits.map((_,i)=>line(point(i,max*scale),point((i+1)%5,max*scale),'#b9b4a0','grid'+j+'-'+i)))}
      {traits.map((_,i)=>line({x:center,y:center},point(i,max),'#b9b4a0','axis'+i))}
      {traits.map((k,i)=>line(point(i,stats[k]),point((i+1)%5,stats[traits[(i+1)%5]]),'#527951','value'+i,3))}
      {traits.map((k,i)=>{const spot=point(i,max*1.30);return <Text key={k} style={{position:'absolute',left:spot.x-25,top:spot.y-11,width:50,textAlign:'center',fontSize:10,fontWeight:'700',color:'#4d5037'}}>{k.slice(0,3).toUpperCase()+' '+stats[k]}</Text>;})}
    </View>
    <Text style={s.muted}>{traits.map(k=>k+' '+stats[k]).join(' · ')}</Text>
  </View>;
}
function Clues({description}:{description:string}){
  return <Text style={s.story}>{description.split(/\*\*/).map((part,i)=><Text key={i} style={i%2?{fontWeight:'800'}:undefined}>{part}</Text>)}</Text>;
}
function Details({ m, now }: { m: Mission; now: number }) {
  return <>
    <View style={s.row}><Text style={s.strong}>{m.name}</Text><Text style={s.tag}>{rules.difficulty[m.difficulty]}</Text></View>
    <Clues description={m.description}/>
    <Text style={s.muted}>{timeLeft(m.minutes * minute)} trip · {m.deadline>now ? "Offer refresh in "+timeLeft(m.deadline-now) : "Reserved while assigning"}</Text>
    <Text style={s.gain}>{m.xp} Proficiency XP · {reward(m.reward)}</Text>
  </>;
}
export function Expeditions({p,now,shards,act,close,error}:{
  p:Progress;now:number;shards:number;act:(a:ExpeditionAction)=>Promise<void>;close:()=>void;error:string;
}){
  const [tab,setTab]=useState(0);
  const [team,setTeam]=useState<FamiliarId[]>([]);
  const [busy,setBusy]=useState(false);
  const b=p.expeditions;
  if(!b) return null;
  const roster=b.roster,m=b.offers.find(o=>o.id===b.reserved);
  const total=teamStats(roster,team),active=activeJobs(b,now);
  const availableTeam=team.filter(id=>p.familiars[id]?.level&&!away(b,id,now));
  const ready=b.jobs.filter(j=>j.end<=now);
  const spare=Object.values(roster).reduce((n,t)=>n+unspent(t),0);
  const combat=m?familiarCombatStats(p,now):undefined;
  const lost=availableTeam.reduce((n,id)=>n+(combat?.rows[familiars.find(f=>f.id===id)!.index].dps??0),0);
  async function run(a:ExpeditionAction){
    if(busy) return;
    setBusy(true);
    try{await act(a);if(a.type==='dispatch'){setTeam([]);setTab(1);}}
    catch{/* parent displays error */}
    finally{setBusy(false);}
  }
  async function change(i:number){
    setTeam([]);if(m) await run({type:'release'});setTab(i);
  }
  function confirmRecall(id:number){
    Alert.alert('Recall expedition?','All companions return immediately. No rewards or Proficiency XP will be earned.',[{text:'Cancel',style:'cancel'},{text:'Recall',style:'destructive',onPress:()=>void run({type:'recall',id})}]);
  }
  return <Modal visible animationType="slide" onRequestClose={()=>{if(!busy){if(m) void change(0);else close();}}}>
    <SafeAreaView style={s.screen}>
      <View style={s.row}><Text style={s.title}>Expeditions</Text><Button label="Close" disabled={busy} run={close}/></View>
      <View style={s.row}>{['Board','Trips '+active.length+'/'+rules.activeLimit+(ready.length?' · '+ready.length+' ready':''),'Roster'+(spare?' · '+spare:'')].map((label,i)=><Button key={i} label={label} disabled={busy||(tab===i&&!m)} run={()=>void change(i)}/>)}</View>
      {!!error&&<Text style={s.warn}>{error}</Text>}
      <ScrollView key={m?.id??'tab'+tab} contentContainerStyle={s.list}>
        {m ? <>
          <View style={s.card}>
            <Details m={m} now={now}/>
            <Text style={s.strong}>Choose 1–3 companions · {team.length}/3</Text>
            <Text>{team.length?team.map(name).join(' + '):'None selected'}</Text>
            <Radar stats={total} max={30}/>
            <Text style={s.warn}>Familiar DPS sacrificed: {formatValue(lost)} ({combat?.total?Math.round(lost/combat.total*100):0}%)</Text>
            {!!team.length&&<Text>{Math.round(share(m,team.length,true)*100)/100} XP each on success · {Math.round(share(m,team.length,false)*100)/100} on failure</Text>}
            <View style={s.row}><Button label="Back" disabled={busy} run={()=>void change(0)}/><Button label={'Dispatch · '+timeLeft(m.minutes*minute)} disabled={busy||!team.length||availableTeam.length!==team.length||active.length>=rules.activeLimit} run={()=>void run({type:'dispatch',id:m.id,team})}/></View>
          </View>
          {familiars.map(f=>{
            const id=f.id,job=away(b,id,now),level=p.familiars[id]?.level??0,picked=team.includes(id);
            return <View key={id} style={[s.card,picked&&s.chosen]}>
              <View style={s.row}><Text style={s.strong}>{f.glyph} {f.name} · {level?'Lv. '+level:'Locked this run'}</Text>
                <Button label={picked?'Remove':'Add'} disabled={!!job||!level||busy||(!picked&&team.length>=rules.teamLimit)} run={()=>setTeam(picked?team.filter(x=>x!==id):[...team,id])}/>
              </View>
              {job&&<Text style={s.warn}>On expedition · {timeLeft(job.end-now)}</Text>}
              <Proficiency roster={roster} id={id}/>
              <Radar stats={teamStats(roster,[id])}/>
            </View>;
          })}
        </>:tab===0?<>
          <Text style={s.muted}>Available companions leave combat until their adventure ends. Choose by reading the clues.</Text>
          {rules.tiers.map((_,slot)=>{
            const o=b.offers.find(x=>x.slot===slot&&x.deadline>now);
            return <View key={slot} style={s.card}>
              <View style={s.row}><Text style={s.tag}>{['Short','Medium','Long'][slot]}</Text><Text style={s.muted}>Next offer in {timeLeft((b.refill[slot]??now)-now)}</Text></View>
              {o?<><Details m={o} now={now}/><Button label="Choose team" disabled={busy||active.length>=rules.activeLimit} run={()=>{setTeam([]);void run({type:'reserve',id:o.id});}}/></>:<Text style={s.muted}>Waiting for a new expedition…</Text>}
            </View>;
          })}
        </>:tab===1?<>
          {!b.jobs.length&&<Text>No expeditions yet.</Text>}
          {[...ready,...active].map(j=>{
            const done=j.end<=now,xp=share(j,j.team.length,j.success);
            return <View key={j.id} style={s.card}>
              <Text style={s.strong}>{j.name} · {done?(j.abandoned?'Abandoned':j.success?'Successful':'Failed'):timeLeft(j.end-now)+' left'}</Text>
              <Text>{j.team.map(name).join(' · ')}</Text>
              {done?<>{!j.abandoned&&<>
                <Text style={s.story}>{report(j)}</Text>
                <Clues description={j.description}/>
                {Object.entries(j.needs).map(([key,need])=><Text key={key} style={s.muted}>{key}: {j.provided?.[key as (typeof traits)[number]]??'—'} / {need}</Text>)}
                {!j.provided&&<Text style={s.muted}>Earlier expedition: team attribute snapshot unavailable.</Text>}
                {j.team.map(id=>{const rank=roster[id]?.rank??0,next=award(roster[id],xp);return <Text key={id} style={s.gain}>{name(id)} · +{Math.round(xp*100)/100} XP{next.rank>rank?' · Rank '+rank+' → '+next.rank:''}</Text>;})}
                {j.success&&<Text>{reward(j.reward)}</Text>}
              </>}
              {j.abandoned&&<Text style={s.muted}>All companions returned. No rewards or XP.</Text>}
              <Button label={j.abandoned?'Dismiss':'Claim'} disabled={busy} run={()=>void run({type:'claim',id:j.id})}/>
              </>:<>
                <View style={s.track}><View style={[s.fill,{width:(100*Math.max(0,Math.min(1,(now-j.start)/(j.end-j.start))))+'%' as `${number}%`}]}/></View>
                <Text>{j.chance}% chance of success · {reward(j.reward)}</Text>
                <Text style={s.muted}>{j.xp} Proficiency XP</Text>
                <View style={s.row}>
                  <Button label="Recall" disabled={busy} run={()=>confirmRecall(j.id)}/>
                  {acceleration(j,now)>0&&<Button label={'Swift Passage · 1 shard · −'+timeLeft(acceleration(j,now))} disabled={busy||shards<1} run={()=>Alert.alert('Swift Passage?','Spend one Stride Shard to bring your companions home sooner.',[{text:'Cancel',style:'cancel'},{text:'Accelerate',onPress:()=>void run({type:'accelerate',id:j.id})}])}/>}
                </View>
              </>}
            </View>;
          })}
        </>:<>
          <Text style={s.muted}>One point per proficiency rank through {rules.pointRanks}. Each attribute caps at {rules.cap}. Proficiency survives rebirth.</Text>
          {familiars.map(f=>{
            const id=f.id,t=roster[id],job=away(b,id,now),stats=teamStats(roster,[id]);
            return <View key={id} style={s.card}>
              <Text style={s.strong}>{f.glyph} {f.name}</Text>
              {job&&<Text style={s.warn}>On expedition · {timeLeft(job.end-now)}</Text>}
              <Proficiency roster={roster} id={id}/><Radar stats={stats}/>
              {unspent(t)>0&&<View style={s.row}>{traits.map(key=><Button key={key} label={key+' +'} disabled={busy||stats[key]>=rules.cap} run={()=>void run({type:'allocate',familiar:id,key})}/>)}</View>}
            </View>;
          })}
        </>}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
const s = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 14, gap: 8, backgroundColor: '#f1ead9' },
  title: { fontSize: 22, fontWeight: '800', color: '#182c24' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
    flexWrap: 'wrap',
  },
  list: { gap: 9, paddingBottom: 40 },
  card: {
    padding: 11,
    borderRadius: 11,
    backgroundColor: '#fffaf0',
    gap: 5,
    borderWidth: 1,
    borderColor: '#d2ded6',
  },
  story: {fontSize:14,color:'#534635',lineHeight:20},
  chosen: { backgroundColor: '#e1f4e9', borderColor: '#16735c' },
  strong: { fontSize: 15, fontWeight: '700', color: '#17372c' },
  muted: { color: '#46534c', fontSize: 13 },
  gain: { color: '#166347', fontWeight: '600' },
  warn: { color: '#963717' },
  link: { fontWeight: '700', color: '#195d88' },
  tag: { color: '#385744', backgroundColor: '#e8f1ea', borderRadius: 5, padding: 4 },
  button: {
    paddingHorizontal: 10,
    minHeight: 40,
    borderRadius: 7,
    backgroundColor: '#135544',
    justifyContent: 'center',
  },
  white: { color: 'white', fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#dfebe1' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#258465' },
});
