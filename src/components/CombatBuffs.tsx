import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { type BuffIndicator } from '../dungeon/buffs';

const size = 34;
const radius = size / 2;
const styles = StyleSheet.create({
  disk: { position:'absolute', width:size, height:size, borderRadius:radius, overflow:'hidden', backgroundColor:'#d7e4dc' },
  window: { position:'absolute', top:0, width:radius, height:size, overflow:'hidden' },
  rotor: { position:'absolute', width:size, height:size },
  fill: { position:'absolute', width:radius, height:size, backgroundColor:'#75ad97' },
});

// Clip each rotating semicircle to its own half of the disk.
function BuffDisk({fraction}:{fraction:number}) {
  return <View pointerEvents="none" style={styles.disk}>
    {[0,1].map(half => {
      const angle = 180 * Math.min(1,Math.max(0,2*fraction-half));
      const offset = half === 0 ? radius : 0;
      return <View key={half} style={[styles.window,{left:offset}]}>
        <View style={[styles.rotor,{left:-offset,transform:[{rotate:angle+'deg'}]}]}>
          <View style={[styles.fill,{left:radius-offset}]}/>
        </View>
      </View>;
    })}
  </View>;
}

export function CombatBuffs({buffs,now}:{buffs:BuffIndicator[];now:number}) {
  if (!buffs.length) return null;
  return <View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:4,paddingHorizontal:8}}>
    {buffs.map(b=>{
      const fraction = b.until && b.duration ? Math.min(1,(b.until-now)/b.duration) : 1;
      return <Pressable key={b.name} accessibilityRole="button" accessibilityLabel={b.name+', '+b.effect}
        onPress={()=>Alert.alert(b.name,[b.effect,b.stacks && b.stacks+' stacks',b.until && Math.max(0,Math.ceil((b.until-Date.now())/1000))+'s remaining'].filter(Boolean).join(' · '))}
        style={{height:34,width:34,alignItems:'center',justifyContent:'center'}}>
        <BuffDisk fraction={fraction}/>
        <Text>{b.icon}</Text>
        {!!b.stacks && <Text style={{position:'absolute',right:0,bottom:0,fontSize:10,color:'white',backgroundColor:'#28473d',paddingHorizontal:2}}>{b.stacks}</Text>}
      </Pressable>;
    })}
  </View>;
}
