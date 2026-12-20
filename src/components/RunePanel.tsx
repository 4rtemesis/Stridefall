import { attributes } from '../dungeon/progression';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { itemById, maxRecipeRank, type GearAction, type Gear } from '../dungeon/equipment';
import { colors, recipes, runeStyles, hoursPerPassiveAttempt, stepsPerAttempt, type Recipe, type Color } from '../dungeon/runes';

export function RunePanel({ act, error, gear, units, start, move, exchange, close }: {
  act:(action:GearAction,id:string)=>void; error:string; gear: Gear; units: number; start: () => Promise<void>; move: (a: number, b: number) => Promise<void>;
  exchange: (from: Color, to: Color) => Promise<void>; close: () => void;
}) {
  const [tab,setTab]=useState<'Enchant'|'Rune matching'>('Enchant');
  const [target,setTarget]=useState('');
  const [choice,choose]=useState<Recipe>('berserking');
  const equipped=Object.values(gear.equipped);
  const ids=Object.keys(gear.owned).filter(id=>itemById.has(id) && !itemById.get(id)?.retired).sort((a,b)=>Number(equipped.includes(b))-Number(equipped.includes(a)));
  const id=ids.includes(target)?target:ids[0];
  const owned=gear.owned[id];
  const recipe=recipes[choice];
  const [selected, select] = useState<number>();
  const [from, setFrom] = useState<Color>('crimson');
  const [to, setTo] = useState<Color>('azure');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const puzzle = gear.puzzle;
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await task(); setNote(''); } catch { setNote('Could not save. Try again.'); } finally { setBusy(false); }
  }
  const button = (label: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={action} style={[s.button, disabled && s.disabled]}><Text style={s.white}>{label}</Text></Pressable>;
  return <Modal visible onRequestClose={close}><SafeAreaView style={s.screen}><ScrollView contentContainerStyle={s.body}>
    <View style={s.row}><Text style={s.title}>Enchanting</Text>{button('Close', close)}</View>
    <View style={s.row}>{(['Enchant','Rune matching'] as const).map(name=><View key={name}>{button(name,()=>setTab(name),tab===name)}</View>)}</View>
    {!!error && <Text>{error}</Text>}
    <Text>◈ Stride Shards · {Math.floor(units / stepsPerAttempt)} · {Math.floor(100 * (units % stepsPerAttempt) / stepsPerAttempt)}% toward next</Text>
    <Text>Earn 1 shard every {hoursPerPassiveAttempt} hours, even offline, plus 1 per {stepsPerAttempt.toLocaleString()} steps. Both fill the same meter.</Text>
    <Text>{colors.map(c => runeStyles[c][0] + ' ' + gear.runes[c]).join('   ')}</Text>
    {tab==='Enchant' ? <>
      <Text style={s.heading}>Choose equipment</Text>
      <ScrollView nestedScrollEnabled style={{maxHeight:145}}>
        {ids.map(key=><Pressable key={key} accessibilityRole="button" onPress={()=>{setTarget(key);choose(gear.owned[key].recipe??'berserking');}}
          style={{padding:10,backgroundColor:key===id?'#c8e9d9':'#e7eeeb'}}>
          <Text>{equipped.includes(key)?'Equipped · ':''}{itemById.get(key)?.name}{gear.owned[key].recipe?' ✦':''}</Text>
        </Pressable>)}
      </ScrollView>
      {!owned ? <Text>Find equipment to enchant.</Text> : <>
        <Text style={s.heading}>{itemById.get(id)?.name} · {owned.recipe?recipes[owned.recipe].name+' \u00b7 Rank '+(owned.recipeRank??1)+'/'+maxRecipeRank:owned.enchantment?'Legacy · +'+owned.enchantment.level+' '+attributes[owned.enchantment.stat].name:'Unenchanted'}</Text>
        {!!owned.recipe && <Text>{recipes[owned.recipe].description}</Text>}
        {(owned.recipe||owned.enchantment) && button('Disenchant',()=>Alert.alert('Remove this enchantment?',owned.recipe?'Recover half of each dust cost, rounded down.':'Legacy enchantments do not refund dust.',[
          {text:'Cancel',style:'cancel'},{text:'Remove',style:'destructive',onPress:()=>act('disenchant',id)}]))}
        <View style={s.row}>{(Object.keys(recipes) as Recipe[]).map(key=><View key={key}>{button(recipes[key].name,()=>choose(key),choice===key)}</View>)}</View>
        <Text>{recipe.description} · {Object.entries(recipe.cost).map(([c,n])=>n+' '+c+' ('+gear.runes[c as Color]+' held)').join(' + ')}</Text>
        {button((owned.recipe===choice?'Upgrade ':'Apply ')+recipe.name,()=>{
          const apply=()=>act({recipe:choice,previous:owned.recipe},id);
          if(owned.recipe===choice) apply();
          else if(owned.recipe||owned.enchantment) Alert.alert('Replace enchantment?', 'Replacing directly gives no dust refund.',[{text:'Cancel',style:'cancel'},{text:'Replace',onPress:apply}]);
          else apply();
        },(owned.recipe===choice&&(owned.recipeRank??1)>=maxRecipeRank)||Object.entries(recipe.cost).some(([c,n])=>gear.runes[c as Color]<n))}
      </>}
    </> : <>
    {puzzle ? <>
      <Text>{puzzle.moves} moves left · Select two adjacent runes to swap.</Text>
      <View>{Array.from({length: 6}, (_, row) => <View key={row} style={s.gridRow}>{puzzle.board.slice(row*6,row*6+6).map((color,col) => {
        const i = row*6+col;
        return <Pressable key={col} accessibilityRole="button" accessibilityLabel={color + ', row ' + (row+1) + ', column ' + (col+1)} accessibilityState={{selected: selected === i}}
          disabled={busy} style={[s.tile, {backgroundColor:runeStyles[color][1]}, selected === i && s.selected]} onPress={() => {
            if (selected === undefined || Math.abs(i%6-selected%6)+Math.abs(row-Math.floor(selected/6)) !== 1) { select(selected === i ? undefined : i); return; }
            const a = selected;
            select(undefined);
            void run(() => move(a, i));
          }}><Text style={s.glyph}>{runeStyles[color][0]}</Text></Pressable>;
      })}</View>)}</View>
      <Text>This board · {colors.map(c => runeStyles[c][0] + ' ' + puzzle.earned[c]).join('   ')}</Text>
    </> : button('Start · 1 Stride Shard', () => void run(start), units < stepsPerAttempt)}
    {!!note && <Text>{note}</Text>}
    <Text style={s.heading}>Transmute</Text>
    <View style={s.row}>{button('From ' + from, () => setFrom(colors[(colors.indexOf(from)+1)%5]))}{button('To ' + to, () => setTo(colors[(colors.indexOf(to)+1)%5]))}{button('Trade 4 for 1', () => void run(() => exchange(from,to)), from === to || gear.runes[from] < 4)}</View>
    </>}
  </ScrollView></SafeAreaView></Modal>;
}
const s=StyleSheet.create({
  screen:{flex:1,backgroundColor:'#f5f7fa'},body:{padding:16,gap:12,maxWidth:520,width:'100%',alignSelf:'center'},
  row:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'},title:{fontWeight:'800',fontSize:22,flex:1},heading:{fontWeight:'700'},
  button:{padding:9,backgroundColor:'#285446',borderRadius:6},white:{color:'white'},disabled:{opacity:0.4},
  gridRow:{flexDirection:'row'},tile:{flex:1,aspectRatio:1,margin:2,borderRadius:8,alignItems:'center',justifyContent:'center'},
  glyph:{color:'white',fontSize:24,fontWeight:'700'},selected:{borderWidth:4,borderColor:'#161b22'},
});
