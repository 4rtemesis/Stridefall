import { useRef, useState, type ComponentRef } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { accessLevel } from '../dungeon/balance';
import {
  attributeIds, catalogItem, compareEquipment, craftCost, craftIssue, enchantingLevel, equipTarget,
  equippedBonuses, fragmentCost, fragmentRarities, gearBalance, inventoryItems, itemById, itemStats,
  rarities, rarityColors, rarityUnlocked, rareBonus, rareSet, rings, salvagePreview, salvageYield,
  sets, setSummary, slotIcons, slotNames, slotRequirement, slots, slotUnlocked, title,
  type CraftTarget, type Fragments, type Gear, type GearAction, type Item, type Rarity, type SalvageSelection, type Slot,
} from '../dungeon/equipment';
import { formatValue } from '../dungeon/format';
import { attributes } from '../dungeon/progression';
import { recipes } from '../dungeon/runes';

const icons = { uncommon: '▲', rare: '◆', epic: '✦' };
export function FragmentLine({ fragments }: { fragments: Fragments }) {
  return <Text numberOfLines={1} adjustsFontSizeToFit style={styles.fragmentLine}
    accessibilityLabel={fragmentRarities.map(r => fragments[r] + ' ' + r + ' fragments').join(', ')}>
    {fragmentRarities.map((r,i) => <Text key={r} style={{ color: rarityColors[r] }}>
      {i > 0 ? '  ' : ''}{icons[r]}{formatValue(fragments[r])}
    </Text>)}
  </Text>;
}

type Actions = (action: GearAction, id: string) => void;
type Props = {
  gear: Gear; shards: number; act: Actions; onSalvage: (selection: SalvageSelection) => void;
  onCraft: (target: CraftTarget) => Promise<string | undefined>; onRunes: () => void;
  close: () => void; message: string; initialItem?: string;
};

function Button({ label, run, disabled, quiet, danger, hint }: {
  label: string; run: () => void; disabled?: boolean; quiet?: boolean; danger?: boolean; hint?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{disabled}}
    disabled={disabled} onPress={run} style={({pressed}) => [styles.button, quiet && styles.quiet, (pressed || disabled) && styles.dim]}>
    <Text style={[styles.buttonText, quiet && styles.ink, danger && styles.loss]}>{label}</Text>
  </Pressable>;
}

function Choice({ label, active, run, disabled, color }: {
  label: string; active: boolean; run: () => void; disabled?: boolean; color?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{selected:active,disabled}}
    disabled={disabled} onPress={run} style={[styles.choice, active && styles.chosen, disabled && styles.dim]}>
    <Text numberOfLines={2} adjustsFontSizeToFit style={[styles.choiceText, color && {color},active && styles.white]}>{label}</Text>
  </Pressable>;
}

function Star({ gear, item, act }: {gear: Gear; item: Item; act: Actions}) {
  const active = !!gear.owned[item.id].locked;
  return <Pressable accessibilityRole="button" accessibilityLabel={(active ? 'Unfavourite ' : 'Favourite ') + item.name}
    accessibilityState={{ selected:active }} onPress={() => act('lock',item.id)} style={styles.star}>
    <Text style={[styles.starText,active && styles.gold]}>{active ? '★' : '☆'}</Text>
  </Pressable>;
}

const name = (gear: Gear, item: Item) => {
  const {rank,copies = 1} = gear.owned[item.id];
  return item.name + (rank ? ' +' + rank : '') + (copies > 1 ? ' ×' + copies : '');
};
const stats = (gear: Gear, item: Item) => {
  const {rank,variation} = gear.owned[item.id];
  return item.ring ? rings[item.ring].description : itemStats(item,rank,variation)
    .map(([stat,n]) => '+' + n + ' ' + attributes[stat].name).join(' · ');
};

function ItemLines({ gear, item, compact, slot }: {gear: Gear; item: Item; compact?: boolean; slot?: Slot}) {
  return <>
    <Text numberOfLines={compact ? 1 : 2} adjustsFontSizeToFit style={[styles.itemName,{color:rarityColors[item.rarity]}]}>
      {slotIcons[slot ?? item.slot]} {name(gear,item)}{gear.owned[item.id].isNew && <Text style={styles.newTag}>  NEW</Text>}
    </Text>
    <Text style={styles.small} numberOfLines={compact ? 1 : 2}>{stats(gear,item)}</Text>
  </>;
}

export function LootPrompt({ id, open }: { id: string; open: () => void }) {
  const item = itemById.get(id);
  if (!item) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={'New equipment: ' + item.name + '. Open inventory'} onPress={open} style={styles.prompt}>
    <Text numberOfLines={2} style={[styles.itemName, { color: rarityColors[item.rarity] }]}>{slotIcons[item.slot]} {item.name}</Text>
  </Pressable>;
}

function effects(gear: Gear, item: Item, includeRing = true) {
  const {recipe,enchantment} = gear.owned[item.id];
  const lines = [];
  if (recipe) lines.push(recipes[recipe].name + ' · ' + recipes[recipe].description);
  if (enchantment) lines.push('+' + enchantment.level + ' ' + attributes[enchantment.stat].name + ' enchantment');
  if (includeRing && item.ring) lines.push(rings[item.ring].description);
  return lines.join(' · ');
}

function Inspection({ gear, item, target, expanded }: {gear: Gear; item: Item; target: Slot; expanded: boolean}) {
  const equipped = gear.equipped[target] === item.id;
  const previous = itemById.get(gear.equipped[target] ?? '');
  const comparison = !equipped && !item.retired ? compareEquipment(gear,item,target,attributes) : undefined;
  const enchantment = effects(gear,item,false);
  const set = item.set && sets[item.set];
  const bonus = set ? '2 pieces · +' + gearBalance.budgets.set + ' ' + attributes[set[2]].name + '   4 pieces · ' + set[3]
    : rareSet(item) ? '2 pieces · ' + rareBonus(item).map(([stat,n]) => '+' + n + ' ' + attributes[stat].name).join(' / ') : '';
  return <>
    <Text style={[styles.itemName,{color:rarityColors[item.rarity]}]} numberOfLines={expanded ? undefined : 1} adjustsFontSizeToFit>
      {slotIcons[target]} {name(gear,item)} · {title(item.rarity)} · {item.retired ? 'Retired' : slotNames[target]}
    </Text>
    <Text style={styles.small} numberOfLines={expanded ? undefined : 1}>
      {equipped && 'Equipped · '}{stats(gear,item)}{enchantment ? ' · ' + enchantment : ''}
    </Text>
    {comparison && <>
      <Text style={styles.small} numberOfLines={expanded ? undefined : 1}>
        {previous ? 'vs ' + previous.name : 'Empty slot'}{'  '}
        {comparison.deltas.map(({stat,value}) => <Text key={stat} style={value > 0 ? styles.gain : styles.loss}>
          {value > 0 ? '+' : ''}{value} {attributes[stat].name}{'  '}
        </Text>)}
        {!comparison.deltas.length && !item.ring && 'Same attributes'}
      </Text>
      {expanded && previous && !!effects(gear,previous) && <Text style={styles.loss}>Remove · {effects(gear,previous)}</Text>}
      {!!comparison.changes.length && <Text style={styles.small} numberOfLines={expanded ? undefined : 1}>
        {comparison.changes.map(c => c.name + ' ' + c.from + ' → ' + c.to + (expanded && c.effects.length ? ' · ' + c.effects.join(' · ') : '')).join('   ')}
      </Text>}
    </>}
    {!!bonus && (expanded || equipped) && <Text style={styles.small} numberOfLines={expanded ? undefined : 2}>{bonus}</Text>}
  </>;
}

function rewardText(scraps: number, fragments: Partial<Fragments>) {
  return [scraps.toLocaleString() + ' scraps', ...fragmentRarities.flatMap(r => {
    const amount = fragments[r];
    return amount ? [amount + ' ' + title(r) + (amount === 1 ? ' fragment' : ' fragments')] : [];
  })].join(' · ');
}

export function EquipmentPanel({ gear, shards, act, onSalvage, onCraft, onRunes, close, message, initialItem }: Props) {
  const [selected,select] = useState(initialItem);
  const [slot,filterSlot] = useState<Slot>();
  const [rarity,filterRarity] = useState<Rarity>();
  const [crafting,setCrafting] = useState(false);
  const [craftSlot,setCraftSlot] = useState<Slot>('boots');
  const [craftRarity,setCraftRarity] = useState<Rarity>('common');
  const [expanded,expand] = useState(false);
  const [busy,setBusy] = useState(false);
  const {height,fontScale} = useWindowDimensions();
  const scrollUpper = height < 700 || fontScale > 1.15 || expanded || slots.length > 6;
  const list = useRef<ComponentRef<typeof FlatList<Item>>>(null);
  const craftList = useRef<ComponentRef<typeof ScrollView>>(null);
  const inventory = inventoryItems(gear,slot,rarity).sort((a,b) =>
    Number(!!gear.owned[b.id].isNew) - Number(!!gear.owned[a.id].isNew) ||
    rarities.indexOf(b.rarity) - rarities.indexOf(a.rarity) || a.name.localeCompare(b.name));
  const salvage = salvagePreview(gear,inventory);
  const focused = selected && gear.owned[selected] ? catalogItem(selected) : undefined;
  const worn = focused && slots.find(s => gear.equipped[s] === focused.id);
  const targetSlot = (item: Item) => equipTarget(gear,item,slot && slotUnlocked(gear,slot) ? slot : undefined);
  const target: CraftTarget = {slot:craftSlot,rarity:craftRarity};
  const issue = craftIssue(gear,target);
  const totals = equippedBonuses(gear).stats;
  const summary = attributeIds.filter(k => totals[k]).map(k => '+' + totals[k] + ' ' + attributes[k].name);
  const groups = [...setSummary(gear,attributes).values()];
  const active = groups.filter(g => g.pieces >= 2);
  const setLine = (g: typeof groups[number]) => g.name + ' · ' + g.pieces + '/4' +
    (g.pieces >= 2 ? ' · ' + g.pair : '') + (g.pieces === 4 && g.full ? ' · ' + g.full : '');

  function inspect(id?: string) {
    select(id);
    if (scrollUpper) {
      if (crafting) craftList.current?.scrollTo({y:0,animated:false});
      else list.current?.scrollToOffset({offset:0,animated:false});
    }
  }
  function chooseSlot(key?: Slot) {
    const next = key === slot ? undefined : key;
    filterSlot(next);
    select(next ? gear.equipped[next] : undefined);
    if (next) setCraftSlot(next);
    list.current?.scrollToOffset({offset:0,animated:false});
  }
  function toggleMode() {
    if (!crafting && slot) setCraftSlot(slot);
    setCrafting(!crafting);
  }
  function equip(item: Item) {
    const dest = targetSlot(item);
    act(item.ring && (dest === 'ring' || dest === 'ring2') ? {ringSlot:dest} : 'equip',item.id);
    select(item.id);
  }
  async function makeItem() {
    if (busy || issue) return;
    setBusy(true);
    try {
      const id = await onCraft(target);
      if (id) inspect(id);
    } finally {
      setBusy(false);
    }
  }
  function confirmBulk() {
    const scope = [slot && slotNames[slot],rarity && title(rarity)].filter(Boolean).join(' · ') || 'All inventory';
    Alert.alert('Salvage ' + salvage.count + (salvage.count === 1 ? ' item?' : ' items?'),
      scope + '\n' + rewardText(salvage.scraps,salvage.fragments) + '\nEquipped and starred items stay safe.',
      [{text:'Cancel',style:'cancel'},{text:'Salvage all',style:'destructive',onPress:() => {
        if (selected && salvage.selection[selected]) select(undefined);
        onSalvage(salvage.selection);
      }}]);
  }
  function confirmOne(item: Item) {
    const fragments = item.rarity === 'common' ? {} : {[item.rarity]:gearBalance.salvageFragments};
    Alert.alert('Salvage ' + item.name + '?','One copy · ' + rewardText(salvageYield(item),fragments),
      [{text:'Cancel',style:'cancel'},{text:'Salvage',style:'destructive',onPress:() => {
        select(undefined);
        act('salvage',item.id);
      }}]);
  }
  const upper = <View style={styles.upper}>
    <View style={styles.grid}>
      {slots.map(key => {
        const unlocked = slotUnlocked(gear,key);
        const item = itemById.get(gear.equipped[key] ?? '');
        return <Pressable key={key} accessibilityRole="button" accessibilityState={{selected:slot===key}}
          accessibilityLabel={slotNames[key] + ', ' + (!unlocked ? 'Legacy ' + slotRequirement(key) : item?.name ?? 'Empty')}
          onPress={() => chooseSlot(key)}
          style={[styles.cell,!unlocked && styles.locked,slot===key && styles.selected]}>
          {item && unlocked ? <ItemLines gear={gear} item={item} compact slot={key}/> : <>
            <Text style={styles.itemName}>{slotIcons[key]} {slotNames[key]}</Text>
            <Text style={styles.small}>{unlocked ? 'Empty' : 'Locked · Legacy ' + slotRequirement(key)}</Text>
          </>}
        </Pressable>;
      })}
    </View>
    <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={() => expand(!expanded)} style={styles.summary}>
      <View style={styles.flex}>
        <Text style={styles.gain} numberOfLines={expanded ? undefined : 1}>{summary.join(' · ') || 'No equipment attributes'}</Text>
        {expanded ? groups.map(g => <Text key={g.name} style={styles.small}>{setLine(g)}</Text>)
          : <Text style={styles.small} numberOfLines={1}>{active.map(setLine).join('   ') || 'No active set bonuses'}</Text>}
      </View>
      <Text style={styles.link}>{expanded ? 'Less ▴' : 'Details ▾'}</Text>
    </Pressable>
    <View style={[styles.inspection,!expanded && styles.compact]}>
      {focused ? <>
        <Inspection gear={gear} item={focused} target={worn || targetSlot(focused)} expanded={expanded}/>
        <View style={styles.actions}>
          <Star gear={gear} item={focused} act={act}/>
          <Pressable accessibilityRole="button" onPress={() => select(undefined)} style={styles.dismiss}><Text style={styles.link}>Done</Text></Pressable>
          <View style={styles.flex}/>
          {worn ? <Button label="Unequip" run={() => act('unequip',focused.id)}/> : <>
            <Button quiet danger label="Salvage" disabled={!!gear.owned[focused.id].locked} run={() => confirmOne(focused)}/>
            {!focused.retired && <Button label={focused.ring ? (targetSlot(focused)==='ring2' ? 'Equip 2' : 'Equip 1') : 'Equip'} run={() => equip(focused)}/>}
          </>}
        </View>
      </> : slot ? <>
        <Text style={styles.itemName}>{slotIcons[slot]} {slotNames[slot]}</Text>
        <Text style={styles.label}>{!slotUnlocked(gear,slot) ? 'Unlock this slot at Legacy ' + slotRequirement(slot) + '.'
          : gear.equipped[slot] ? 'Tap the highlighted slot to clear the filter.' : 'Empty · Equip an item below or craft one for this slot.'}</Text>
      </> : <>
        <Text style={styles.itemName}>Gear overview · {Object.values(gear.equipped).filter(Boolean).length} equipped</Text>
        <Text style={styles.label} numberOfLines={expanded ? undefined : 2}>{summary.join(' · ') || 'Choose a slot to filter inventory and crafting.'}</Text>
        <Text style={styles.small} numberOfLines={expanded ? undefined : 2}>{groups.map(setLine).join('   ') || 'Select an item to compare stats and set effects.'}</Text>
      </>}
    </View>
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.loss}>{message}</Text>}
  </View>;

  const filter = slot && <Pressable accessibilityRole="button" accessibilityLabel="Clear slot filter" onPress={() => chooseSlot()} style={styles.filter}>
    <Text style={styles.link}>{slotNames[slot]} ×</Text>
  </Pressable>;
  const inventoryHeader = <View style={styles.upper}>
    <View style={styles.row}>
      <Text style={styles.section}>Inventory</Text>
      {filter}
      <View style={styles.flex}/>
      <Button label={'Salvage all · ' + salvage.count} disabled={!salvage.count} run={confirmBulk}/>
    </View>
    <View style={styles.row}>
      {[undefined,...rarities].map(r => <Choice key={r ?? 'all'} label={r ? title(r) : 'All'} color={r && rarityColors[r]}
        active={rarity===r} run={() => {
          filterRarity(r);
          list.current?.scrollToOffset({offset:0,animated:false});
        }}/>)}
    </View>
  </View>;
  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={styles.screen}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[styles.heading,styles.flex]} numberOfLines={1} adjustsFontSizeToFit>Equipment</Text>
        {accessLevel(gear) >= enchantingLevel && <Button quiet label={'Enchant · ' + formatValue(shards) + ' ◈'} run={onRunes}/>}
        <Button label="Close" run={close}/>
      </View>
      {!scrollUpper && upper}
      {/* Keep the list mounted so long inventories retain their native scroll position. */}
      <View style={styles.flex}>
        <View style={crafting ? styles.hidden : styles.flex} pointerEvents={crafting ? 'none' : 'auto'}
          accessibilityElementsHidden={crafting} importantForAccessibility={crafting ? 'no-hide-descendants' : 'auto'}>
          {!scrollUpper && inventoryHeader}
          <FlatList ref={list} data={inventory} keyExtractor={item => item.id} style={styles.flex}
            ListHeaderComponent={scrollUpper ? <>{upper}{inventoryHeader}</> : undefined}
            ListEmptyComponent={<Text style={styles.label}>No stored items match these filters.</Text>}
            contentContainerStyle={styles.stack}
            renderItem={({item}) => <View style={[styles.inventoryRow,focused?.id===item.id && styles.selected]}>
              <Pressable accessibilityRole="button" accessibilityLabel={'Inspect ' + item.name} accessibilityState={{selected:focused?.id===item.id}}
                style={styles.itemBody} onPress={() => inspect(item.id)}>
                <ItemLines gear={gear} item={item}/>
              </Pressable>
              <Star gear={gear} item={item} act={act}/>
              {!item.retired && <Button label="Equip" hint={'Equip ' + item.name + ' to ' + slotNames[targetSlot(item)]} run={() => equip(item)}/>}
            </View>}/>
        </View>
        {crafting && <ScrollView ref={craftList} style={styles.flex} contentContainerStyle={styles.stack}>
          {scrollUpper && upper}
          <View style={styles.row}>
            <Text style={styles.section}>Crafting</Text>{filter}
          </View>
          <View style={styles.row}>
            {slots.filter(s => s !== 'ring2').map(s => {
              const key = s === 'ring' && slot === 'ring2' && slotUnlocked(gear,'ring2') ? 'ring2' : s;
              const unlocked = slotUnlocked(gear,key);
              return <Choice key={key} label={(s === 'ring' ? 'Ring' : slotNames[s]) + (unlocked ? '' : '\nLegacy ' + slotRequirement(key))}
                active={key===craftSlot} disabled={!unlocked} run={() => setCraftSlot(key)}/>;
            })}
          </View>
          <View style={styles.row}>
            {rarities.map((r,i) => {
              const unlocked = rarityUnlocked(gear,r);
              return <Choice key={r} label={title(r) + (unlocked ? '' : '\nDungeon ' + gearBalance.rarityDungeons[i])}
                disabled={!unlocked} color={rarityColors[r]} active={craftRarity===r} run={() => setCraftRarity(r)}/>;
            })}
          </View>
          <View style={styles.recipe}>
            <Text style={styles.itemName}>Random {title(craftRarity)} · {slotNames[craftSlot]}</Text>
            <Text style={styles.label}>{gear.scraps.toLocaleString()} / {craftCost(target).toLocaleString()} scraps
              {craftRarity !== 'common' && '   ·   ' + gear.fragments[craftRarity] + ' / ' + fragmentCost(craftRarity) + ' ' + title(craftRarity) + ' fragments'}
            </Text>
            {!!issue && <Text style={styles.loss}>{issue}</Text>}
            <Button label="Craft random item" disabled={busy || !!issue} run={() => void makeItem()}/>
          </View>
        </ScrollView>}
      </View>
      <View style={styles.footer}>
        <View style={styles.flex}>
          <Text style={styles.itemName} adjustsFontSizeToFit numberOfLines={1}>{gear.scraps.toLocaleString()} scraps</Text>
          <FragmentLine fragments={gear.fragments}/>
        </View>
        <Button label={crafting ? 'Inventory' : 'Crafting'} run={toggleMode}/>
      </View>
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: {flex:1, paddingHorizontal:12, paddingTop:4, gap:5, backgroundColor:'#f3f6ef'},
  flex: {flex:1},
  hidden: {position:'absolute',top:0,bottom:0,left:0,right:0,opacity:0},
  heading: {fontSize:21, fontWeight:'800', color:'#182c24'},
  section: {fontSize:16,fontWeight:'800',color:'#182c24'},
  row: {flexDirection:'row',alignItems:'center',gap:4},
  upper: {gap:4},
  grid: {flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:4},
  cell: {width:'49.4%',minHeight:46,paddingHorizontal:7,paddingVertical:4,borderRadius:8,borderWidth:1,borderColor:'#cbdace',backgroundColor:'#e4ece5',justifyContent:'center'},
  locked: {borderStyle:'dashed',backgroundColor:'#eff2ed'},
  itemName: {fontSize:14,fontWeight:'700',color:'#182c24'},
  small: {fontSize:12,color:'#46534c',lineHeight:16},
  label: {fontSize:13,color:'#46534c'},
  newTag: {fontSize:10,fontWeight:'800',color:'#25633e'},
  fragmentLine: {fontSize:12,fontWeight:'700',fontVariant:['tabular-nums']},
  summary: {flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:5,minHeight:42},
  inspection: {borderWidth:1,borderColor:'#c6d8cc',backgroundColor:'#e9f2ec',borderRadius:10,paddingHorizontal:9,paddingVertical:6,gap:2,justifyContent:'center'},
  compact: {minHeight:130},
  actions: {flexDirection:'row',alignItems:'center',gap:4,marginTop:2},
  dismiss: {minHeight:40,justifyContent:'center',paddingHorizontal:4},
  link: {color:'#205541',fontSize:13,fontWeight:'700'},
  gain: {fontSize:13,color:'#155d32',fontWeight:'700'},
  loss: {fontSize:13,color:'#9b233d',fontWeight:'700'},
  filter: {backgroundColor:'#d5e9dc',paddingHorizontal:7,minHeight:38,borderRadius:7,justifyContent:'center'},
  choice: {flex:1,minHeight:42,borderRadius:7,paddingHorizontal:1,justifyContent:'center',backgroundColor:'#e4ece5'},
  choiceText: {textAlign:'center',fontWeight:'700',fontSize:12,color:'#214b3c'},
  chosen: {backgroundColor:'#214b3c'},
  white: {color:'#fff'},
  stack: {gap:5,paddingBottom:8},
  inventoryRow: {flexDirection:'row',alignItems:'center',paddingHorizontal:6,minHeight:56,borderRadius:9,backgroundColor:'#e4ece5',borderWidth:1,borderColor:'transparent'},
  selected: {backgroundColor:'#d3e9da',borderColor:'#256747'},
  itemBody: {flex:1,justifyContent:'center',paddingVertical:7,minHeight:52},
  star: {width:42,minHeight:42,alignItems:'center',justifyContent:'center'},
  starText: {fontSize:24,color:'#596a60'},
  gold: {color:'#865500'},
  button: {borderRadius:8,backgroundColor:'#214b3c',minHeight:40,justifyContent:'center',alignItems:'center',paddingHorizontal:10},
  quiet: {backgroundColor:'#dce7df'},
  dim: {opacity:0.45},
  buttonText: {fontSize:13,fontWeight:'700',color:'#fff'},
  ink: {color:'#214b3c'},
  recipe: {padding:10,gap:6,backgroundColor:'#e4ece5',borderRadius:8},
  footer: {flexDirection:'row',alignItems:'center',gap:8,minHeight:54,borderTopWidth:1,borderColor:'#c6d5cc',paddingVertical:6},
  prompt: {maxWidth:'100%',paddingHorizontal:8,minHeight:36,justifyContent:'center',borderRadius:12,borderWidth:1,borderColor:'#706191',backgroundColor:'#faf6ff'},
});
