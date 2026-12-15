import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { attributeIds, inventoryItems, salvagePreview, type SalvageSelection, rareSet, rareBonus, enchantingLevel, salvageYield, catalogItem, rings, slotNames, slotUnlocked, rarityUnlocked, slotRequirement, canCraft, craftCost, changeGear, equippedBonuses, gearBalance, itemById, itemStats, rarities, rarityColors,
  sets, slotIcons, slots, title, type CraftTarget, type Gear, type GearAction, type Item, type Rarity, type SetId, type Slot } from '../dungeon/equipment';
import { attributes } from '../dungeon/progression';

const statValue = Math.round;
const statLine = (item: Item, rank: number, variation?: number) => itemStats(item, rank, variation)
  .map(([stat, value]) => '+' + statValue(value) + ' ' + attributes[stat].name).join(' / ');
const gearName = (gear: Gear, item: Item) => item.name + (gear.owned[item.id].rank ? ' +' + gear.owned[item.id].rank : '');

function Button({ label, run, disabled = false }: { label: string; run: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={run} style={[styles.button, disabled && styles.disabled]}>
    <Text style={styles.buttonText}>{label}</Text>
  </Pressable>;
}

function ItemText({ gear, item, compact }: { gear: Gear; item: Item; compact?: boolean }) {
  return <>
    <Text style={[styles.name, { color: rarityColors[item.rarity] }]}>{slotIcons[item.slot]} {gearName(gear, item)}{(gear.owned[item.id].copies ?? 1) > 1 && ` ×${gear.owned[item.id].copies}`}{gear.owned[item.id].isNew && <Text style={styles.newTag}>  NEW</Text>}</Text>
    {!compact && <Text style={styles.label}>{title(item.rarity)} · {item.retired ? 'Retired accessory' : item.ring ? 'Ring' : slotNames[item.slot]}</Text>}
    {item.ring && <Text style={styles.label}>{rings[item.ring].description}</Text>}
    <Text style={styles.label}>{itemStats(item, gear.owned[item.id].rank, gear.owned[item.id].variation).map(([stat, value]) => '+' + statValue(value) + ' ' + attributes[stat].name).join(' · ')}</Text>
  </>;
}

function Comparison({ gear, item }: { gear: Gear; item: Item }) {
  const current = equippedBonuses(gear);
  const next = equippedBonuses(changeGear(gear, 'equip', item.id));
  const equipped = gear.equipped[item.slot];
  const previous = equipped && itemById.get(equipped);
  const delta = attributeIds.map(stat => ({ stat, value: statValue(next.stats[stat] - current.stats[stat]) })).filter(({ value }) => value !== 0);
  const setChanges = (Object.keys(sets) as SetId[]).flatMap(id => [2, 4].flatMap(count => {
    const before = (current.counts[id] ?? 0) >= count;
    const after = (next.counts[id] ?? 0) >= count;
    return before === after ? [] : [title(id) + ' ' + count + '-piece ' + (after ? 'activates' : 'deactivates')];
  }));
  const motif = rareSet(item);
  const pieces = motif ? current.rareCounts.get(motif) ?? 0 : 0;
  if (item.retired) return <Text style={styles.label}>Retired accessory · available to salvage</Text>;
  if (item.ring) return <>{(['ring','ring2'] as const).filter(s=>slotUnlocked(gear,s)).map(s=><Text key={s} style={styles.label}>{slotNames[s]} · {itemById.get(gear.equipped[s] ?? '')?.name ?? 'Empty'}</Text>)}</>;
  return <>
    {motif && <Text style={pieces >= 2 ? styles.gain : styles.label}>
      {item.name.slice(0, item.name.lastIndexOf(' '))} · {pieces >= 2 ? '2-piece active' : pieces + '/2 equipped'} · {rareBonus(item).map(([stat, value]) => '+' + value + ' ' + attributes[stat].name).join(' / ')}
    </Text>}
    {item.set && <Text style={styles.label}>{title(item.set)} · 2 pieces +{gearBalance.budgets.set} {attributes[sets[item.set][2]].name}. 4 pieces: {sets[item.set][3]}</Text>}
    {equipped !== item.id && <>
      <Text style={styles.label}>{previous ? 'Compared with ' + gearName(gear, previous) : 'Compared with empty slot'}</Text>
      {delta.length ? <View style={styles.row}>{delta.map(({ stat, value }) =>
        <Text key={stat} style={value > 0 ? styles.gain : styles.loss}>{value > 0 ? '+' : ''}{value} {attributes[stat].name}</Text>)}</View>
        : <Text style={styles.label}>Same attribute totals</Text>}
      {Array.from(current.rareCounts.keys()).map(key => (current.rareCounts.get(key) ?? 0) >= 2 && (next.rareCounts.get(key) ?? 0) < 2 &&
        <Text key={key} style={styles.loss}>Previous Rare pair deactivates</Text>)}
      {motif && pieces < 2 && (next.rareCounts.get(motif) ?? 0) >= 2 && <Text style={styles.gain}>Rare pair activates</Text>}
      {setChanges.map(change => <Text key={change} style={styles.label}>{change}</Text>)}
    </>}
  </>;
}

type Actions = (action: GearAction, id: string) => void;
export function LootPrompt({ id, open }: { id: string; open: () => void }) {
  const item = itemById.get(id);
  if (!item) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={'New equipment: ' + item.name + '. Open inventory'} onPress={open} style={styles.prompt}>
    <Text numberOfLines={2} style={[styles.slotText, { color: rarityColors[item.rarity] }]}>{slotIcons[item.slot]} {item.name}</Text>
  </Pressable>;
}

export function EquipmentPanel({ gear, shards, act, onSalvage, onCraft, onRunes, close, message, tutorials, finishTutorial }: { shards: number; tutorials: string[]; finishTutorial: (id: string) => void; gear: Gear; act: Actions; onSalvage: (selection: SalvageSelection) => void; onCraft: (target: CraftTarget) => Promise<string | undefined>; onRunes: () => void; close: () => void; message: string }) {
  const [selected, select] = useState<string>();
  const [craftSlot, setCraftSlot] = useState<Slot>('boots');
  const [craftRarity, setCraftRarity] = useState<Rarity>('common');
  const [menu, setMenu] = useState<'slot' | 'rarity' | 'set'>();
  const [menuTop, setMenuTop] = useState(0);
  const closeMenu = () => setMenu(undefined);
  const [craftSet, setCraftSet] = useState<SetId>();
  const inspect = (id: string) => { if (!Object.values(gear.equipped).includes(id) && Object.keys(gear.owned).length > 1) finishTutorial('salvage'); select(id); };
  const [slot, setSlot] = useState<Slot>();
  const [rarity, setRarity] = useState<Rarity>();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  async function craftItem() {
    finishTutorial('craft');
    const id = await onCraft(target);
    if (!id) return;
    setSlot(undefined); setRarity(undefined);
    list.current?.scrollTo({ y: 0, animated: false });
  }
  const bonuses = equippedBonuses(gear);
  const focused = selected && gear.owned[selected] ? catalogItem(selected) : undefined;
  const equipped = focused && Object.values(gear.equipped).includes(focused.id);
  const ownership = focused && gear.owned[focused.id];
  const enchanting = gear.prestigeLevel >= enchantingLevel;
  const inventory = inventoryItems(gear, slot, rarity).sort((a, b) => Number(!!gear.owned[b.id].isNew) - Number(!!gear.owned[a.id].isNew) || rarities.indexOf(b.rarity) - rarities.indexOf(a.rarity) || a.name.localeCompare(b.name));
  const salvage = salvagePreview(gear, inventory);
  function confirmSalvage() {
    const scope = [slot && (slot === 'ring' || slot === 'ring2' ? 'Rings' : slotNames[slot]), rarity && title(rarity)].filter(Boolean).join(' · ') || 'All inventory';
    Alert.alert('Salvage all matching gear?',
      `${scope}\nPermanently destroy ${salvage.count} ${salvage.count === 1 ? 'item' : 'items'} for ${salvage.scraps.toLocaleString()} scraps, including spare copies. Equipped and starred items are protected.`,
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Salvage all', style: 'destructive', onPress: () => onSalvage(salvage.selection) }]);
  }
  const allowCraftSet = craftRarity === 'epic' && craftSlot !== 'ring';
  const target: CraftTarget = { slot: craftSlot, rarity: craftRarity, set: allowCraftSet ? craftSet : undefined };
  const craftable = canCraft(gear, target);
  const cost = craftCost(target);
  return <Modal visible animationType="slide" onRequestClose={() => menu ? closeMenu() : selected ? select(undefined) : close()}>
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <View><Text accessibilityRole="header" style={styles.heading}>Equipment</Text>
          <Text style={styles.label}>{gear.scraps.toLocaleString()} scraps</Text>
        </View>
        {enchanting && <Button label={'Enchant · ' + shards + ' ◈'} run={onRunes} />}
        <Button label="Close" run={close} />
      </View>
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.loss}>{message}</Text>}
      <View style={styles.loadout}>
        <View style={styles.equippedColumn}>
          <Text accessibilityRole="header" style={styles.name}>Equipped</Text>
          {slots.map(key => {
            const requirement = slotRequirement(key);
            if (!slotUnlocked(gear,key)) return <Text key={key} style={styles.equippedSlot}>{slotNames[key]} · Legacy {requirement}</Text>;
            const id = gear.equipped[key];
            const item = id ? itemById.get(id) : undefined;
            return <Pressable key={key} accessibilityRole="button" accessibilityLabel={item ? gearName(gear, item) : title(key) + ', empty'}
              disabled={!item} style={styles.equippedSlot} onPress={() => item && inspect(item.id)}>
              <Text numberOfLines={1} style={[styles.slotText, item && { color: rarityColors[item.rarity] }]}>
                {slotIcons[key]} {item ? gearName(gear, item) : slotNames[key]}
              </Text>
              {item && <Text numberOfLines={1} adjustsFontSizeToFit style={styles.slotStats}>{gear.owned[item.id].isNew && <Text style={styles.newTag}>NEW  </Text>}{statLine(item, gear.owned[item.id].rank, gear.owned[item.id].variation)}</Text>}
            </Pressable>;
          })}
        </View>
        <View style={styles.statsColumn}>
          <Text accessibilityRole="header" style={styles.name}>Gear stats</Text>
          {attributeIds.map(key => bonuses.stats[key] > 0 && <Text key={key} style={styles.gain}>+{statValue(bonuses.stats[key])} {attributes[key].name}</Text>)}
          {attributeIds.every(key => !bonuses.stats[key]) && <Text style={styles.label}>Equip armor to gain stats.</Text>}
          {bonuses.active && <Text style={styles.label}>{title(bonuses.active)} set active</Text>}
        </View>
      </View>
      <View style={styles.inventoryHeader} onLayout={({ nativeEvent: { layout } }) => setMenuTop(layout.y + layout.height + 3)}>
        <View style={styles.craftSelectors}>
          <Button label={(craftSlot === 'ring' ? 'Ring' : slotNames[craftSlot]) + ' ▾'} run={() => setMenu('slot')} />
          <Button label={title(craftRarity) + ' ▾'} run={() => setMenu('rarity')} />
        </View>
        <Button label={'Craft · ' + cost.toLocaleString()} disabled={!craftable || gear.scraps < cost} run={() => void craftItem()} />
      </View>
      {!tutorials.includes('craft') && (gear.scraps > 0 || Object.keys(gear.owned).length > 0) &&
        <Pressable accessibilityRole="button" onPress={() => finishTutorial('craft')}><Text style={styles.gain}>Choose a slot and rarity to craft with scraps.  ×</Text></Pressable>}
      {!craftable && <Text style={styles.label}>No new items available for this recipe.</Text>}
      {allowCraftSet && <Text style={styles.label}>Epic set · {craftSet ? title(craftSet) : 'Any'}</Text>}
      <View style={styles.inventoryTitle}>
        <Text accessibilityRole="header" style={styles.name}>Inventory</Text>
        <Button label={'Salvage all · ' + salvage.count} disabled={!salvage.count} run={confirmSalvage} />
      </View>
      {!tutorials.includes('salvage') && Object.keys(gear.owned).length > 1 && inventory.length > 0 &&
        <Pressable accessibilityRole="button" onPress={() => finishTutorial('salvage')}><Text style={styles.gain}>Tap a spare piece to inspect or salvage it. Star pieces you want to keep.  ×</Text></Pressable>}
      <View style={styles.filters}>
        {slots.filter(key => key !== 'ring2' && slotUnlocked(gear,key)).map(key => <FilterIcon key={key} label={key==='ring'?'Rings':title(key)} icon={slotIcons[key]} selected={key === slot} run={() => setSlot(key === slot ? undefined : key)} />)}
        <View style={styles.filterDivider} />
        {rarities.filter(key => rarityUnlocked(gear, key) || Object.keys(gear.owned).some(id => catalogItem(id)?.rarity === key)).map(key => <FilterIcon key={key} label={title(key)} icon={['\u25CF', '\u25B2', '\u25C6', '\u2726'][rarities.indexOf(key)]} color={rarityColors[key]} selected={key === rarity} run={() => setRarity(key === rarity ? undefined : key)} />)}
      </View>
      <ScrollView style={{ flex: 1 }} ref={list} contentContainerStyle={styles.stack}>
        {!inventory.length && <Text style={styles.label}>No stored equipment matches.</Text>}
        {inventory.map(item => <View key={item.id} style={styles.inventoryRow}>
          <Pressable accessibilityRole="button" accessibilityHint={title(item.rarity) + ' · ' + slotNames[item.slot]} style={styles.inventoryItem} onPress={() => inspect(item.id)}>
            <ItemText gear={gear} item={item} compact />
          </Pressable>
          <Favorite active={!!gear.owned[item.id].locked} toggle={() => { if (Object.keys(gear.owned).length > 1) finishTutorial('salvage'); act('lock', item.id); }} />
        </View>)}
      </ScrollView>
      {menu && <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close crafting options" onPress={closeMenu} />
        <View pointerEvents="box-none" style={[styles.dropdown, { top: menuTop }]}>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.menuOptions}>
          {menu === 'slot' ? slots.filter(key => key !== 'ring2' && slotRequirement(key) <= gear.prestigeLevel).map(key =>
            <Button key={key} label={key === 'ring' ? 'Ring' : slotNames[key]} disabled={key === craftSlot}
              run={() => { setCraftSlot(key); closeMenu(); finishTutorial('craft'); }} />)
            : menu === 'rarity' ? rarities.map(key => {
              const unlocked = rarityUnlocked(gear, key);
              const unlock = gearBalance.rarityDungeons[rarities.indexOf(key)];
              return <Button key={key} disabled={!unlocked}
                label={title(key) + (unlocked ? ' · ' + craftCost({ slot: craftSlot, rarity: key }) : ' · Dungeon ' + unlock)}
                run={() => {
                  if (key === 'epic' && craftSlot !== 'ring') { setMenu('set'); return; }
                  setCraftRarity(key); setCraftSet(undefined); closeMenu();
                }} />;
            })
            : [undefined, ...Object.keys(sets) as SetId[]].map(id =>
              <Button key={id ?? 'any'} label={id ? title(id) : 'Any set'} disabled={allowCraftSet && id === craftSet}
                run={() => { setCraftRarity('epic'); setCraftSet(id); closeMenu(); }} />)}
          </ScrollView>
        </View>
      </View>}
      {focused && ownership && <View style={styles.tooltipOverlay}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close equipment details" onPress={() => select(undefined)} />
        <ScrollView style={[styles.detail, { flexGrow: 0, maxHeight: '88%' }]} contentContainerStyle={{ gap: 6 }} accessibilityViewIsModal>
          <View style={styles.header}><View style={styles.detailText}><ItemText gear={gear} item={focused} /></View>
            <Favorite active={!!ownership.locked} toggle={() => act('lock', focused.id)} />
          </View>
          <Comparison gear={gear} item={focused} />
          <View style={styles.row}>
            {focused.ring && !equipped ? (['ring','ring2'] as const).filter(s => slotUnlocked(gear,s)).map(s => <Button key={s} label={'Equip · ' + slotNames[s]} run={() => act({ringSlot:s}, focused.id)} />) : !focused.retired && <Button label={equipped ? 'Unequip' : 'Equip'} run={() => act(equipped ? 'unequip' : 'equip', focused.id)} />}
            <Button label={'Salvage · ' + salvageYield(focused) + ' scraps'} disabled={Boolean(ownership.locked || (equipped && (ownership.copies ?? 1) <= 1))} run={() => Alert.alert('Salvage ' + focused.name + '?', 'Permanently destroy this item for ' + salvageYield(focused) + ' scraps.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Salvage', style: 'destructive', onPress: () => { act('salvage', focused.id); select(undefined); } }])} />
            <Button label="Close" run={() => select(undefined)} />
          </View>
        </ScrollView>
      </View>}
    </SafeAreaView>
  </Modal>;
}

function FilterIcon({ label, icon, color, selected, run }: { label: string; icon: string; color?: string; selected: boolean; run: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={'Filter ' + label} accessibilityState={{ selected }} onPress={run}
    style={[styles.filter, selected && styles.filterSelected]}>
    <Text style={[styles.filterGlyph, color && { color }]}>{icon}</Text>
  </Pressable>;
}

function Favorite({ active, toggle }: { active: boolean; toggle: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={active ? 'Remove from favorites' : 'Favorite item'}
    accessibilityHint="Favorites are protected from destruction" accessibilityState={{ selected: active }} onPress={toggle} style={styles.favorite}>
    <Text style={[styles.star, active && styles.starActive]}>{active ? '\u2605' : '\u2606'}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, paddingTop: 8, backgroundColor: '#f3f6ef' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  heading: { fontSize: 24, color: '#182c24', fontWeight: '800' },
  newTag: { fontSize: 10, fontWeight: '800', color: '#25633e' },
  name: { fontSize: 16, color: '#182c24', fontWeight: '800' },
  label: { color: '#46534c', fontSize: 14 },
  stack: { gap: 5, paddingBottom: 40 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  detail: { borderWidth: 1, borderColor: '#75938a', borderRadius: 12, padding: 12, gap: 5, backgroundColor: '#e9f2ec' },
  dropdown: { position: 'absolute', bottom: 24, left: 16, right: 16 },
  menuOptions: { gap: 6, padding: 10, backgroundColor: '#f3f6ef', borderRadius: 10, borderWidth: 1, borderColor: '#75938a', elevation: 6 },
  loadout: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  equippedColumn: { flex: 3, gap: 4 },
  statsColumn: { flex: 2, gap: 4, borderRadius: 10, backgroundColor: '#e5eee7', padding: 9 },
  equippedSlot: { backgroundColor: '#e4ece5', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 7, minHeight: 32, justifyContent: 'center' },
  slotStats: { fontSize: 11, color: '#46534c' },
  slotText: { color: '#46534c', fontSize: 13, fontWeight: '700' },
  inventoryTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  craftSelectors: { flex: 1, gap: 4 },
  inventoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  filters: { flexDirection: 'row', gap: 3, alignItems: 'center', marginVertical: 7 },
  filter: { flex: 1, minHeight: 38, borderRadius: 7, borderWidth: 1, borderColor: '#d5e0d8', alignItems: 'center', justifyContent: 'center' },
  filterSelected: { borderColor: '#266647', backgroundColor: '#cce5d5' },
  filterDivider: { height: 25, width: 1, backgroundColor: '#b5c5ba', marginHorizontal: 3 },
  filterGlyph: { fontSize: 18, fontWeight: '700', color: '#274b3b' },
  inventoryRow: { flexDirection: 'row', alignItems: 'flex-start', borderRadius: 10, backgroundColor: '#e4ece5' },
  inventoryItem: { flex: 1, paddingHorizontal: 9, paddingVertical: 5, gap: 1 },
  favorite: { minWidth: 42, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  star: { fontSize: 25, color: '#596a60' },
  starActive: { color: '#865500' },
  detailText: { flex: 1 },
  tooltipOverlay: { ...StyleSheet.absoluteFill, backgroundColor: '#10241866', justifyContent: 'center', padding: 16 },
  button: { borderRadius: 8, backgroundColor: '#214b3c', minHeight: 42, justifyContent: 'center', paddingHorizontal: 11 },
  disabled: { opacity: 0.44 },
  buttonText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  gain: { color: '#155d32', fontWeight: '700' },
  loss: { color: '#9b233d', fontWeight: '700' },
  prompt: { maxWidth: '100%', paddingHorizontal: 8, minHeight: 36, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#706191', backgroundColor: '#faf6ff' },
});
