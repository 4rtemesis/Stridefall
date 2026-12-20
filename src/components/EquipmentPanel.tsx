import { useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { accessLevel } from '../dungeon/balance';
import {
  catalogItem,
  enchantingLevel,
  equipTarget,
  fragmentRarities,
  gearBalance,
  inventoryItems,
  itemById,
  rarities,
  rarityColors,
  rarityUnlocked,
  salvagePreview,
  salvageYield,
  slotIcons,
  slotNames,
  slotUnlocked,
  slots,
  title,
  type CraftTarget,
  type Fragments,
  type GearAction,
  type Item,
  type Portrait,
  type Rarity,
  type SalvageSelection,
  type Slot,
} from '../dungeon/equipment';
import { formatValue } from '../dungeon/format';
import { effectiveAttributes, pendingPoints, type Progress } from '../dungeon/progression';
import { Button, EquipmentTile, frames, LiveStats, ui } from './ArmoryKit';
import { CharacterTab, PortraitChooser, type CharacterActions } from './CharacterTab';
import { GearInspection } from './GearInspection';
import { Forge, marks, Resources, type ForgeActions } from './Forge';

export function FragmentLine({ fragments }: { fragments: Fragments }) {
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      style={{ fontWeight: '700', fontSize: 12 }}
      accessibilityLabel={fragmentRarities.map((r) => fragments[r] + ' ' + r + ' fragments').join(', ')}
    >
      {fragmentRarities.map((r) => (
        <Text key={r} style={{ color: rarityColors[r] }}>
          {marks[r]}
          {formatValue(fragments[r])}{' '}
        </Text>
      ))}
    </Text>
  );
}

export function LootPrompt({ id, open }: { id: string; open: () => void }) {
  const item = itemById.get(id);
  if (!item) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={'New equipment: ' + item.name + '. Open inventory'}
      onPress={open}
      style={ui.panel}
    >
      <Text numberOfLines={2} style={[ui.label, { color: frames[item.rarity] }]}>
        {slotIcons[item.slot]} {item.name}
      </Text>
    </Pressable>
  );
}

type Props = ForgeActions &
  CharacterActions & {
    p: Progress;
    clock: number;
    shards: number;
    act: (action: GearAction, id: string) => Promise<void>;
    onSalvage: (selection: SalvageSelection) => Promise<void>;
    pick: (id: Portrait) => Promise<void>;
    onRunes: () => void;
    close: () => void;
    message: string;
    initialItem?: string;
  };
type Sheet = 'portrait' | 'craft' | 'inspection';
const rewardText = (scraps: number, fragments: Partial<Fragments>) =>
  [
    scraps + ' scraps',
    ...fragmentRarities.flatMap((r) => (fragments[r] ? [fragments[r] + ' ' + r + ' fragments'] : [])),
  ].join(' · ');

function ItemActions({
  gear,
  focus,
  dest,
  worn,
  busy,
  apply,
  replace,
}: {
  gear: Progress['gear'];
  focus: Item;
  dest: Slot;
  worn?: Slot;
  busy: boolean;
  apply: (action: GearAction) => void;
  replace: (s: Slot) => void;
}) {
  const locked = !!gear.owned[focus.id].locked;
  const one = () =>
    Alert.alert(
      'Salvage ' + focus.name + '?',
      'One copy · ' +
        rewardText(
          salvageYield(focus),
          focus.rarity === 'common' ? {} : { [focus.rarity]: gearBalance.salvageFragments },
        ),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Salvage', style: 'destructive', onPress: () => apply('salvage') },
      ],
    );
  return (
    <View style={ui.wrap}>
      {worn ? (
        <>
          <Button primary label="Find Replacement" onPress={() => replace(worn)} />
          <Button label="Unequip" onPress={() => apply('unequip')} disabled={busy} />
        </>
      ) : (
        <>
          {!focus.retired && (
            <Button
              primary
              label="Equip"
              disabled={busy || !slotUnlocked(gear, dest)}
              onPress={() => apply(dest === 'ring' || dest === 'ring2' ? { ringSlot: dest } : 'equip')}
            />
          )}
          <Button danger label="Salvage" onPress={one} disabled={busy || locked} />
        </>
      )}
      <Button
        label={locked ? '★' : '☆'}
        hint={locked ? 'Unprotect item' : 'Protect item'}
        active={locked}
        onPress={() => apply('lock')}
        disabled={busy}
      />
    </View>
  );
}

export function EquipmentPanel(props: Props) {
  const { p, clock, shards, act, onSalvage, onCraft, convert, onRunes, close, message, initialItem } = props;
  const { gear } = p;
  const { width, height, fontScale } = useWindowDimensions();
  const [bodyWidth, measure] = useState(Math.min(620, width - 24));
  const [inventoryTab, switchTab] = useState(!!initialItem);
  const [sheet, open] = useState<Sheet | undefined>(initialItem ? 'inspection' : undefined);
  const [expanded, expand] = useState(false);
  const [selected, select] = useState(initialItem);
  const [slot, filterSlot] = useState<Slot>();
  const [rarity, filterRarity] = useState<Rarity>();
  const [ringTarget, chooseRing] = useState<Slot>();
  const [craftTarget, setCraftTarget] = useState<CraftTarget>({ rarity: 'common', slot: 'boots' });
  const [result, reveal] = useState<string>();
  const [fromForge, returnToForge] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const sheetScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const list = useRef<ComponentRef<typeof FlatList<Item>>>(null);
  const columns = Math.max(
    2,
    Math.min(6, Math.floor((bodyWidth + 6) / (80 * Math.min(1.4, Math.max(1, fontScale))))),
  );
  const tileSize = Math.floor((bodyWidth - 6 * (columns - 1)) / columns);
  const inventory = useMemo(
    () =>
      inventoryItems(gear, slot, rarity).sort(
        (a, b) =>
          Number(!!gear.owned[b.id].isNew) - Number(!!gear.owned[a.id].isNew) ||
          rarities.indexOf(b.rarity) - rarities.indexOf(a.rarity) ||
          a.name.localeCompare(b.name),
      ),
    [gear, slot, rarity],
  );
  const salvage = useMemo(() => salvagePreview(gear, inventory), [gear, inventory]);
  const item = selected && gear.owned[selected] ? catalogItem(selected) : undefined;
  const worn = item && slots.find((s) => gear.equipped[s] === item.id);
  const target = item && (worn ?? equipTarget(gear, item, ringTarget ?? slot));
  const points = pendingPoints(p);
  const values = effectiveAttributes(p, clock);
  const inspecting = sheet === 'inspection' && !!item;

  const compact = inspecting && height < 720;
  async function commit(work: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function dismiss() {
    open(fromForge ? 'craft' : undefined);
    returnToForge(false);
    expand(false);
    select(undefined);
  }
  function inspect(id: string, crafted = false) {
    select(id);
    chooseRing(undefined);
    returnToForge(crafted);
    expand(false);
    open('inspection');
  }
  function tab(inventory: boolean) {
    select(undefined);
    open(undefined);
    returnToForge(false);
    switchTab(inventory);
  }
  function filter(s?: Slot, r?: Rarity) {
    if (s || r)
      setCraftTarget((t) => ({
        ...t,
        slot: s === 'ring2' ? 'ring' : (s ?? t.slot),
        rarity: r && rarityUnlocked(gear, r) ? r : t.rarity,
      }));
    filterSlot(s);
    filterRarity(r);
    tab(true);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }
  function bulk() {
    const scope =
      [slot && slotNames[slot], rarity && title(rarity)].filter(Boolean).join(' · ') || 'All inventory';
    Alert.alert(
      'Salvage ' + salvage.count + ' ' + (salvage.count === 1 ? 'item?' : 'items?'),
      scope +
        '\n' +
        rewardText(salvage.scraps, salvage.fragments) +
        '\nEquipped and protected items stay safe.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Salvage all',
          style: 'destructive',
          onPress: () =>
            void commit(async () => {
              dismiss();
              await onSalvage(salvage.selection);
            }),
        },
      ],
    );
  }
  return (
    <Modal visible animationType="slide" onRequestClose={sheet ? dismiss : close}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.body} onLayout={(event) => measure(event.nativeEvent.layout.width)}>
          <View style={ui.row}>
            <Button
              stretch
              active={!inventoryTab}
              label={'Character' + (points ? '  +' + points : '')}
              onPress={() => tab(false)}
            />
            <Button stretch active={inventoryTab} label="Inventory" onPress={() => tab(true)} />
            <Button label="×" hint="Close character and inventory" onPress={close} />
          </View>
          {!!message && !sheet && (
            <Text accessibilityLiveRegion="polite" style={ui.down}>
              {message}
            </Text>
          )}
          <View style={ui.flex}>
            <View
              style={inventoryTab ? ui.flex : styles.hidden}
              pointerEvents={inventoryTab ? 'auto' : 'none'}
              accessibilityElementsHidden={!inventoryTab}
              importantForAccessibility={inventoryTab ? 'auto' : 'no-hide-descendants'}
            >
              <LiveStats values={values} />
              {!compact && (
                <>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.rail}
                    contentContainerStyle={ui.row}
                  >
                    <Button active={!rarity} label="All" onPress={() => filter(slot)} />
                    {rarities.map((r) => (
                      <Pressable
                        key={r}
                        accessibilityRole="button"
                        accessibilityState={{ selected: r === rarity }}
                        onPress={() => filter(slot, rarity === r ? undefined : r)}
                        style={[ui.button, { paddingHorizontal: 7 }, rarity === r && ui.chosen]}
                      >
                        <Text style={[ui.label, { color: frames[r] }]}>{title(r)}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.rail}
                    contentContainerStyle={ui.row}
                  >
                    <Button label="All slots" active={!slot} onPress={() => filter(undefined, rarity)} />
                    {slots
                      .filter((s) => slotUnlocked(gear, s))
                      .map((s) => (
                        <Button
                          key={s}
                          active={slot === s}
                          label={slotNames[s]}
                          onPress={() => filter(slot === s ? undefined : s, rarity)}
                        />
                      ))}
                  </ScrollView>
                  <View style={[ui.row, { marginBottom: 6 }]}>
                    <Text style={[ui.muted, ui.flex]} numberOfLines={1}>
                      {slot ? slotNames[slot] + ' · ' : ''}
                      {inventory.length} stored
                    </Text>
                    <Button
                      label={'Salvage All · ' + salvage.count}
                      disabled={busy || !salvage.count}
                      onPress={bulk}
                    />
                  </View>
                </>
              )}
              <FlatList
                key={columns}
                ref={list}
                style={ui.flex}
                numColumns={columns}
                data={inventory}
                columnWrapperStyle={{ gap: 6 }}
                contentContainerStyle={{ gap: 6, paddingBottom: 8 }}
                keyExtractor={(entry) => entry.id}
                initialNumToRender={24}
                ListEmptyComponent={
                  <Text style={[ui.muted, { textAlign: 'center', padding: 14 }]}>
                    {slot || rarity
                      ? 'No items match these filters.'
                      : 'Find gear in battle or craft your first item.'}
                  </Text>
                }
                renderItem={({ item: entry }) => (
                  <EquipmentTile
                    size={tileSize}
                    gear={gear}
                    item={entry}
                    selected={selected === entry.id}
                    onPress={() => inspect(entry.id)}
                  />
                )}
              />
              <View style={styles.footer}>
                <View style={ui.flex}>
                  <Resources gear={gear} />
                </View>
                <Button
                  label="Craft"
                  primary
                  onPress={() => {
                    select(undefined);
                    expand(false);
                    open('craft');
                  }}
                />
              </View>
            </View>
            {!inventoryTab && (
              <View style={ui.flex}>
                <CharacterTab
                  {...props}
                  width={bodyWidth}
                  values={values}
                  selected={selected}
                  inspect={inspect}
                  replace={(s) => filter(s)}
                  customize={() => {
                    expand(false);
                    open('portrait');
                  }}
                />
                {accessLevel(gear) >= enchantingLevel && (
                  <Button label={'Enchant · ' + formatValue(shards) + ' Stride Shards'} onPress={onRunes} />
                )}
              </View>
            )}
          </View>
          {!!sheet && (sheet !== 'inspection' || inspecting) && (
            <>
              {(!inspecting || expanded) && (
                <Pressable accessibilityLabel="Dismiss sheet" onPress={dismiss} style={styles.scrim} />
              )}
              <View
                style={[
                  styles.sheet,
                  inspecting && !expanded
                    ? { height: Math.min(height * 0.45, 390) }
                    : { maxHeight: '91%', position: 'absolute', bottom: 0, left: 0, right: 0 },
                ]}
              >
                <View style={ui.row}>
                  <Text style={[ui.heading, ui.flex]}>
                    {inspecting ? 'Equipment' : sheet === 'portrait' ? 'Portraits' : 'Forge'}
                  </Text>
                  {sheet !== 'portrait' && (
                    <Button label={expanded ? 'Collapse' : 'Expand'} onPress={() => expand(!expanded)} />
                  )}
                  <Button label="×" hint="Close sheet" onPress={dismiss} />
                </View>
                {!!message && <Text style={ui.down}>{message}</Text>}
                <ScrollView
                  ref={sheetScroll}
                  key={selected ?? sheet}
                  style={{
                    flexShrink: 1,
                    flexGrow: inspecting && !expanded ? 1 : 0,
                    maxHeight: sheet === 'craft' && !expanded ? height * 0.52 : undefined,
                  }}
                  contentContainerStyle={{ paddingBottom: 8 }}
                >
                  {sheet === 'portrait' ? (
                    <PortraitChooser
                      current={gear.portrait}
                      pick={(id) =>
                        void commit(async () => {
                          await props.pick(id);
                          dismiss();
                        })
                      }
                    />
                  ) : sheet === 'craft' ? (
                    <Forge
                      gear={gear}
                      target={craftTarget}
                      change={setCraftTarget}
                      result={result}
                      inspect={(id) => inspect(id, true)}
                      busy={busy}
                      make={() =>
                        void commit(async () => {
                          const id = await onCraft(craftTarget, gear.forgeRevision ?? 0);
                          if (id) {
                            reveal(id);
                            sheetScroll.current?.scrollTo({ y: 0, animated: false });
                          }
                        })
                      }
                      exchange={(tier, n) => void commit(() => convert(tier, n, gear.forgeRevision ?? 0))}
                    />
                  ) : (
                    item &&
                    target && (
                      <GearInspection
                        p={p}
                        clock={clock}
                        item={item}
                        target={target}
                        worn={!!worn}
                        choose={chooseRing}
                      />
                    )
                  )}
                </ScrollView>
                {inspecting && item && target && (
                  <ItemActions
                    gear={gear}
                    focus={item}
                    dest={target}
                    worn={worn}
                    busy={busy}
                    replace={(s) => filter(s)}
                    apply={(action) =>
                      void commit(async () => {
                        await act(action, item.id);
                        if (action !== 'lock') dismiss();
                      })
                    }
                  />
                )}
              </View>
            </>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#10141e', paddingHorizontal: 12 },
  body: { flex: 1, width: '100%', maxWidth: 620, alignSelf: 'center', paddingVertical: 6, gap: 8 },
  hidden: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: 0 },
  rail: { flexGrow: 0, flexShrink: 0, height: 50 },
  footer: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderColor: '#4d4650',
  },
  sheet: {
    backgroundColor: '#1b2130',
    borderWidth: 1,
    borderColor: '#88704b',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    padding: 10,
    gap: 8,
  },
  scrim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#06080dbb' },
});
