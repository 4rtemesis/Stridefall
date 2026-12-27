import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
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
  salvagePreview,
  salvageYield,
  scrapIncome,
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
import { previewEquipment, type Progress } from '../dungeon/progression';
import { Button, GearChoice, EquipmentTile, frames, ui } from './ArmoryKit';
import { CharacterTab, PortraitChooser, type CharacterActions } from './CharacterTab';
import { GearInspection } from './GearInspection';
import { RunePanel } from './RunePanel';
import { Forge, marks, type ForgeActions } from './Forge';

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
    runes: Omit<React.ComponentProps<typeof RunePanel>, 'gear' | 'act' | 'shortcut'>;
    lastPanel: number;
    remember: (index: number) => void;
    act: (action: GearAction, id: string) => Promise<void>;
    onSalvage: (selection: SalvageSelection) => Promise<void>;
    pick: (id: Portrait) => Promise<void>;
    onRunes: (active: boolean) => void;
    close: () => void;
    message: string;
    initialItem?: string;
  };
type Sheet = 'portrait' | 'inspection';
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
  enchant,
  replace,
}: {
  gear: Progress['gear'];
  focus: Item;
  dest: Slot;
  worn?: Slot;
  busy: boolean;
  apply: (action: GearAction) => void;
  enchant?: () => void;
  replace: (s: Slot) => void;
}) {
  const locked = !!gear.owned[focus.id].locked;
  const one = () =>
    Alert.alert(
      'Salvage ' + focus.name + '?',
      'One copy · ' +
        rewardText(
          scrapIncome(gear, salvageYield(focus)).scraps - gear.scraps,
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
          {enchant && <Button label="Enchant" onPress={enchant} />}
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
  const { p, clock, act, onSalvage, onCraft, convert, onRunes, close, message, initialItem } = props;
  const { gear } = p;
  const { width, height, fontScale } = useWindowDimensions();
  const [bodyWidth, measure] = useState(Math.min(620, width - 24));
  const unlocked = accessLevel(gear) >= enchantingLevel;
  const labels = unlocked
    ? ['Character', 'Inventory', 'Crafting', 'Enchanting']
    : ['Character', 'Inventory', 'Crafting'];
  const panel = Math.min(props.lastPanel, labels.length - 1);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentWidth = useRef(0);
  const [pageHeight, setPageHeight] = useState(height - 140);

  const [shortcut, setShortcut] = useState<{ slot: Slot }>();
  const [characterItem, setCharacterItem] = useState<string>();
  function pageAccessibility(index: number) {
    const hidden = panel !== index;
    return {
      'aria-hidden': hidden,
      accessibilityElementsHidden: hidden,
      importantForAccessibility: hidden ? ('no-hide-descendants' as const) : ('auto' as const),
    };
  }
  function navigate(index: number) {
    dismiss();
    setMarked(null);
    props.remember(index);
    pager.current?.scrollTo({ x: index * bodyWidth, animated: true });
  }
  useEffect(() => {
    onRunes(panel === 3 && unlocked);
    return () => onRunes(false);
  }, [panel, unlocked, onRunes]);
  const [sheet, open] = useState<Sheet | undefined>(initialItem ? 'inspection' : undefined);

  const [selected, select] = useState(initialItem);
  const [slot, filterSlot] = useState<Slot>();
  const [rarity, filterRarity] = useState<Rarity>();
  const [ringTarget, chooseRing] = useState<Slot>();
  const [craftTarget, setCraftTarget] = useState<CraftTarget>({ rarity: 'common', slot: 'boots' });
  const [result, reveal] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [gridHeight, setGridHeight] = useState(0);
  const [marked, setMarked] = useState<string[] | null>(null);
  const [firstIndex, setFirstIndex] = useState(0);
  const columns = Math.max(
    2,
    Math.min(
      6,
      Math.floor((bodyWidth + 6) / ((height < 760 ? 65 : 80) * Math.min(1.4, Math.max(1, fontScale)))),
    ),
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
  const rowsThatFit = (space: number) => Math.max(1, Math.floor((space + 6) / (tileSize + 6)));
  const needsPages = inventory.length > columns * rowsThatFit(gridHeight);
  const pageSize = columns * rowsThatFit(gridHeight - (needsPages ? 42 : 0));
  const anchor = selected ? inventory.findIndex((entry) => entry.id === selected) : firstIndex;
  const pageCount = Math.max(1, Math.ceil(inventory.length / pageSize));
  const inventoryPage = Math.max(0, Math.min(pageCount - 1, Math.floor(anchor / pageSize)));
  const salvage = useMemo(() => salvagePreview(gear, marked ? inventory.filter(item=>marked.includes(item.id)) : inventory), [gear, inventory, marked]);
  function mark(item:Item) {
    if (!salvagePreview(gear,[item]).count) return;
    select(undefined);
    setMarked(ids=>ids?.includes(item.id) ? ids.filter(id=>id!==item.id) : [...ids ?? [],item.id]);
  }
  const focusId = panel === 0 ? characterItem : panel === 2 ? result : selected;
  const item = focusId && gear.owned[focusId] ? catalogItem(focusId) : undefined;
  const worn = item && slots.find((s) => gear.equipped[s] === item.id);
  const target = item && (worn ?? equipTarget(gear, item, ringTarget ?? (panel === 1 ? slot : undefined)));

  const change =
    (panel === 1 || panel === 2) && item && target && !worn && !item.retired && slotUnlocked(gear, target)
      ? previewEquipment(p, item, target, clock)
      : undefined;
  const inspecting = panel <= 2 && !!item && sheet !== 'portrait';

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
    open(undefined);

    if (panel === 0) setCharacterItem(undefined);
    else if (panel === 2) reveal(undefined);
    else select(undefined);
  }
  function inspect(id: string, page: number) {
    if (page === 0) setCharacterItem(id);
    else select(id);
    if (page === 1) chooseRing(undefined);

    open('inspection');
  }
  function filter(s?: Slot, r?: Rarity) {
    setMarked(null);
    filterSlot(s);
    filterRarity(r);
    select(undefined);
    open(undefined);

    navigate(1);
    setFirstIndex(0);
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
          text: marked ? 'Salvage selected' : 'Salvage all',
          style: 'destructive',
          onPress: () =>
            void commit(async () => {
              dismiss();
              await onSalvage(salvage.selection);
              setMarked(null);
            }),
        },
      ],
    );
  }
  const inspection = ((sheet === 'portrait' && panel === 0) || inspecting) && (
    <>
      {!inspecting && <Pressable accessibilityLabel="Dismiss sheet" onPress={dismiss} style={styles.scrim} />}
      <View
        style={[
          styles.sheet,
          (panel !== 1 || !inspecting) && { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 5 },
        ]}
      >
        {!inspecting && (
          <View style={ui.row}>
            <Text style={[ui.heading, ui.flex]}>Portraits</Text>
            <Button label="×" hint="Close sheet" onPress={dismiss} />
          </View>
        )}
        {!!message && <Text style={ui.down}>{message}</Text>}
        <View key={focusId ?? sheet}>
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
          ) : (
            item &&
            target && (
              <GearInspection
                p={p}
                change={change}
                item={item}
                target={target}
                worn={!!worn}
                choose={chooseRing}
              />
            )
          )}
        </View>
        {inspecting && item && target && (
          <ItemActions
            gear={gear}
            enchant={
              unlocked && worn
                ? () => {
                    setShortcut({ slot: worn });

                    navigate(3);
                  }
                : undefined
            }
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
  );
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={marked ? ()=>setMarked(null) : inspecting || (panel === 0 && sheet === 'portrait') ? dismiss : close}
    >
      <SafeAreaView style={styles.screen}>
        <Pressable
          accessible={false}
          onPress={inspecting ? dismiss : undefined}
          style={styles.body}
          onLayout={(event) => measure(event.nativeEvent.layout.width)}
        >
          <View style={ui.row}>
            <Text style={[ui.heading, ui.flex]}>{labels[panel]}</Text>
            <Button label="×" hint="Close character management" onPress={close} />
          </View>
          {!!message && !inspection && <Text style={ui.down}>{message}</Text>}
          <ScrollView
            horizontal
            pagingEnabled
            directionalLockEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            ref={pager}
            style={ui.flex}
            onContentSizeChange={(size) => {
              if (size === contentWidth.current) return;
              contentWidth.current = size;
              pager.current?.scrollTo({ x: panel * bodyWidth, animated: false });
            }}
            scrollEventThrottle={32}
            onScroll={(e) => {
              const x = e.nativeEvent.contentOffset.x;
              const index = Math.round(x / bodyWidth);
              if (
                index >= 0 &&
                index < labels.length &&
                Math.abs(x - index * bodyWidth) < 1 &&
                index !== panel
              ) {
                dismiss();
                setMarked(null);
                props.remember(index);
              }
            }}
          >
            <View
              {...pageAccessibility(0)}
              onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}
              style={{ width: bodyWidth }}
            >
              <CharacterTab
                {...props}
                width={bodyWidth}
                height={pageHeight}
                dismissInspection={dismiss}
                selected={characterItem}
                inspect={(id) => (characterItem === id ? dismiss() : inspect(id, 0))}
                replace={(s) => filter(s)}
                customize={() => {
                  setCharacterItem(undefined);
                  open('portrait');
                }}
              />
              {panel === 0 && sheet !== 'portrait' && inspection}
            </View>
            <View {...pageAccessibility(1)} style={{ width: bodyWidth }}>
              <View style={{ flexDirection: 'row', gap: 2 }}>
                {rarities.map((r) => (
                  <GearChoice
                    key={r}
                    kind={r}
                    selected={rarity === r}
                    onPress={() => filter(slot, rarity === r ? undefined : r)}
                  />
                ))}
                {slots
                  .filter((s) => slotUnlocked(gear, s))
                  .map((s) => (
                    <GearChoice
                      key={s}
                      kind={s}
                      selected={slot === s}
                      onPress={() => filter(slot === s ? undefined : s, rarity)}
                    />
                  ))}
              </View>
              <View style={[ui.row, { marginBottom: 6 }]}>
                <Text style={[ui.muted, ui.flex]} numberOfLines={1}>
                  {slot ? slotNames[slot] + ' · ' : ''}
                  {marked ? salvage.count+' selected' : inventory.length+' stored'}
                </Text>
                {marked && <Button label="Cancel" onPress={()=>setMarked(null)}/>}
                <Button
                  label={marked ? 'Salvage Selected' : 'Salvage All · ' + salvage.count}
                  disabled={busy || !salvage.count}
                  onPress={() => {
                    dismiss();
                    bulk();
                  }}
                />
              </View>

              <View
                onLayout={(e) => setGridHeight(e.nativeEvent.layout.height)}
                style={{ flex: 1, minHeight: 0 }}
              >
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {inventory.slice(inventoryPage * pageSize, (inventoryPage + 1) * pageSize).map((entry) => (
                    <EquipmentTile
                      key={entry.id}
                      size={tileSize}
                      gear={gear}
                      item={entry}
                      selecting={!!marked}
                      selected={marked ? marked.includes(entry.id) : selected === entry.id}
                      onLongPress={()=>mark(entry)}
                      onPress={() => {
                        if (marked) { mark(entry); return; }
                        setFirstIndex(inventory.indexOf(entry));
                        if (selected === entry.id) dismiss();
                        else inspect(entry.id, 1);
                      }}
                    />
                  ))}
                </View>
                {!inventory.length && (
                  <Text style={ui.muted}>
                    {slot || rarity
                      ? 'No items match these filters.'
                      : 'Find gear in battle or craft your first item.'}
                  </Text>
                )}
                {needsPages && (
                  <View style={[ui.row, { justifyContent: 'center', marginTop: 'auto' }]}>
                    <Button
                      label="‹"
                      hint="Previous inventory page"
                      disabled={!inventoryPage}
                      onPress={() => {
                        dismiss();
                        setFirstIndex((inventoryPage - 1) * pageSize);
                      }}
                    />
                    <Text style={ui.muted}>
                      {inventoryPage + 1} / {pageCount}
                    </Text>
                    <Button
                      label="›"
                      hint="Next inventory page"
                      disabled={inventoryPage + 1 >= pageCount}
                      onPress={() => {
                        dismiss();
                        setFirstIndex((inventoryPage + 1) * pageSize);
                      }}
                    />
                  </View>
                )}
              </View>
              {panel === 1 && inspection}
            </View>
            <View {...pageAccessibility(2)} style={{ width: bodyWidth }}>
              <Forge
                gear={gear}
                target={craftTarget}
                change={(target) => {
                  dismiss();
                  setCraftTarget(target);
                }}
                busy={busy}
                make={() =>
                  void commit(async () => {
                    const id = await onCraft(craftTarget, gear.forgeRevision ?? 0);
                    if (id) {
                      chooseRing(undefined);
                      open('inspection');
                      reveal(id);
                    }
                  })
                }
                exchange={(tier, n) => void commit(() => convert(tier, n, gear.forgeRevision ?? 0))}
              />
              {panel === 2 && inspecting && (
                <Pressable accessible={false} onPress={dismiss} style={StyleSheet.absoluteFill} />
              )}
              {panel === 2 && inspection}
            </View>
            {unlocked && (
              <View {...pageAccessibility(3)} style={{ width: bodyWidth }}>
                <RunePanel {...props.runes} act={act} gear={gear} shortcut={shortcut} />
              </View>
            )}
          </ScrollView>
          {sheet === 'portrait' && inspection}
          <View style={ui.row}>
            {labels.map((label, i) => (
              <Button stretch key={label} label={label} active={panel === i} onPress={() => navigate(i)} />
            ))}
          </View>
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#10141e', paddingHorizontal: 12 },
  body: { flex: 1, width: '100%', maxWidth: 620, alignSelf: 'center', paddingVertical: 6, gap: 8 },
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
