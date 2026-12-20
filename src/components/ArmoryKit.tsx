import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import {
  attributeIds,
  equippedBonuses,
  itemStats,
  rareSet,
  slotNames,
  type Attribute,
  type Gear,
  type Item,
  type Portrait,
  type SetId,
  type Ring,
  type Slot,
  type Stats,
} from '../dungeon/equipment';
import { attributes } from '../dungeon/progression';

export const frames = { common: '#a9afbd', uncommon: '#68cd89', rare: '#69adff', epic: '#c18aff' };
const ink = {
  damage: '#ff776b',
  critical: '#ffcf61',
  haste: '#69aaff',
  familiarDamage: '#75d786',
  abilityPower: '#cd93ff',
  autoRage: '#55dce5',
};
const icons: Record<Attribute, ImageSourcePropType> = {
  damage: require('../../assets/armory/damage.png'),
  critical: require('../../assets/armory/critical.png'),
  haste: require('../../assets/armory/haste.png'),
  familiarDamage: require('../../assets/armory/familiarDamage.png'),
  abilityPower: require('../../assets/armory/abilityPower.png'),
  autoRage: require('../../assets/armory/autoRage.png'),
};
export const faces: Record<Portrait, ImageSourcePropType> = {
  ember: require('../../assets/armory/ember.png'),
  frost: require('../../assets/armory/frost.png'),
  thorn: require('../../assets/armory/thorn.png'),
  dusk: require('../../assets/armory/dusk.png'),
};
const ring = require('../../assets/armory/ring.png');
export const artwork: Record<Slot, ImageSourcePropType> = {
  helmet: require('../../assets/armory/helmet.png'),
  chestguard: require('../../assets/armory/chestguard.png'),
  legguards: require('../../assets/armory/legguards.png'),
  boots: require('../../assets/armory/boots.png'),
  ring,
  ring2: ring,
};
const ringArt: Record<Ring,ImageSourcePropType> = {
  hunter: require('../../assets/armory/ring-hunter.png'),
  gleaner: require('../../assets/armory/ring-gleaner.png'),
  fortune: require('../../assets/armory/ring-fortune.png'),
  dawn: require('../../assets/armory/ring-dawn.png'),
  hemorrhage: require('../../assets/armory/ring-hemorrhage.png'),
  caller: require('../../assets/armory/ring-caller.png'),
  well: require('../../assets/armory/ring-well.png'),
  comet: require('../../assets/armory/ring-comet.png'),
  archon: require('../../assets/armory/ring-archon.png'),
};
const emblems: Record<SetId, string> = {
  assassin: '♠',
  stormbringer: 'ϟ',
  bloodreaver: '♥',
  commander: '♛',
  spellblade: '†',
  duelist: '⚔︎',
  ravager: '✸',
  wildstalker: '♣',
  spellweaver: '✶',
  berserker: 'ᛒ',
  beastmaster: '♞',
  chronomancer: '◷',
  soulbinder: '∞',
  channeler: '◈',
  overlord: '♜',
};
export const ui = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  stack: { gap: 10, paddingBottom: 16 },
  panel: {
    padding: 10,
    gap: 7,
    backgroundColor: '#1a202d',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#394152',
  },
  label: { fontSize: 14, color: '#f1eadc', fontWeight: '600' },
  muted: { color: '#bac1d0', fontSize: 13, lineHeight: 18 },
  heading: { color: '#f7d695', fontSize: 18, fontWeight: '800' },
  gold: { color: '#f0c774' },
  up: { color: '#76e5ac' },
  down: { color: '#ff918a' },
  button: {
    minWidth: 40,
    minHeight: 42,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    backgroundColor: '#242b3a',
    borderWidth: 1,
    borderColor: '#475063',
  },
  action: { backgroundColor: '#eac079', borderColor: '#ffe2a6' },
  dark: { color: '#211914' },
  faded: { opacity: 0.46 },
  chosen: { borderColor: '#efc16e', backgroundColor: '#413425' },
  tile: {
    aspectRatio: 1,
    borderRadius: 7,
    borderWidth: 2,
    backgroundColor: '#202633',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { position: 'absolute', inset: 0, borderWidth: 2, borderColor: '#fff2ac', borderRadius: 5 },
  footer: {
    width: '100%',
    backgroundColor: '#0c101b',
    paddingVertical: 2,
    minHeight: 19,
    justifyContent: 'center',
  },
  bonusRow: { flexDirection: 'row', justifyContent: 'space-evenly' },
  bonus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 1 },
  tag: {
    position: 'absolute',
    top: 0,
    fontWeight: '800',
    fontSize: 13,
    paddingHorizontal: 3,
    backgroundColor: '#10141dec',
    color: '#ffdb93',
    borderBottomRightRadius: 5,
  },
  right: { right: 0, borderBottomLeftRadius: 4 },
  count: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#10141def',
    color: '#eee6d6',
    fontSize: 11,
    paddingHorizontal: 3,
  },
  strip: {
    flexDirection: 'row',
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#1c2230',
    borderWidth: 1,
    borderColor: '#363d4b',
  },
});

export function Button({
  label,
  onPress,
  active,
  primary,
  disabled,
  danger,
  hint,
  stretch,
}: {
  label: string;
  onPress: () => void;
  active?: boolean;
  primary?: boolean;
  disabled?: boolean;
  danger?: boolean;
  hint?: string;
  stretch?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ?? label}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        stretch && ui.flex,
        active && ui.chosen,
        primary && ui.action,
        (pressed || disabled) && ui.faded,
      ]}
    >
      <Text
        style={[ui.label, active && ui.gold, primary && ui.dark, danger && ui.down, { textAlign: 'center' }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function StatIcon({ stat, size = 18 }: { stat: Attribute; size?: number }) {
  return <Image source={icons[stat]} style={{ width: size, height: size, tintColor: ink[stat] }} />;
}

function LiveTotal({ stat, value }: { stat: Attribute; value: number }) {
  const previous = useRef(value);
  const [direction, setDirection] = useState(0);
  useEffect(() => {
    const change = value - previous.current;
    previous.current = value;
    if (!change) return;
    setDirection(change);
    const timer = setTimeout(() => setDirection(0), 1100);
    return () => clearTimeout(timer);
  }, [value]);
  return (
    <View
      accessible
      accessibilityLabel={attributes[stat].name + ' ' + value}
      style={[
        ui.flex,
        ui.bonus,
        { gap: 3, borderRadius: 4, paddingVertical: 4 },
        direction > 0
          ? { backgroundColor: '#164232' }
          : direction < 0
            ? { backgroundColor: '#57232b' }
            : null,
      ]}
    >
      <StatIcon stat={stat} size={14} />
      <Text maxFontSizeMultiplier={1.15} style={[ui.label, direction > 0 && ui.up, direction < 0 && ui.down]}>
        {value}
      </Text>
    </View>
  );
}

export function LiveStats({ values }: { values: Stats }) {
  return (
    <View style={ui.strip}>
      {attributeIds.map((stat) => (
        <LiveTotal key={stat} stat={stat} value={values[stat]} />
      ))}
    </View>
  );
}

export function EquipmentTile({
  gear,
  item,
  size,
  worn,
  selected,
  onPress,
}: {
  gear: Gear;
  item: Item;
  size: number;
  worn?: boolean;
  selected?: boolean;
  onPress?: () => void;
}) {
  const owned = gear.owned[item.id];
  const stats = itemStats(item, owned.rank, owned.variation).filter(([, n]) => n !== 0);
  const rare = rareSet(item);
  const set = item.set ?? rare;
  const bonuses = worn ? equippedBonuses(gear) : undefined;
  const pieces = item.set
    ? (bonuses?.counts[item.set] ?? 0)
    : rare
      ? Math.min(2, bonuses?.rareCounts.get(rare) ?? 0)
      : 0;
  const cap = item.set ? 4 : 2;
  const info = stats.map(([key, n]) => attributes[key].name + ' ' + n).join(', ');
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={[
        (onPress ? 'Inspect ' : '') + item.name,
        item.rarity,
        slotNames[item.slot],
        info,
        worn && set && pieces + ' of ' + cap,
        owned.locked && 'Protected',
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        ui.tile,
        { width: size, borderColor: frames[item.rarity] },
        (selected || pressed) && { backgroundColor: '#55452c' },
      ]}
    >
      <View style={{ flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
        <Image source={item.ring ? ringArt[item.ring] : artwork[item.slot]} resizeMode="contain" style={{ width: '84%', height: '92%' }} />
        {set && (
          <Text allowFontScaling={false} style={[ui.tag, { left: 0 }]}>
            {emblems[set]}
          </Text>
        )}
        {(owned.locked || owned.isNew || (owned.copies ?? 1) > 1) && (
          <Text allowFontScaling={false} style={[ui.tag, ui.right]}>
            {owned.locked ? '★' : owned.isNew ? '•' : ''}
            {(owned.copies ?? 1) > 1 ? '×' + owned.copies : ''}
          </Text>
        )}
        {worn && set && (
          <Text allowFontScaling={false} style={ui.count}>
            {pieces}/{cap}{' '}
            {Array.from({ length: cap / 2 }, (_, i) => (
              <Text key={i} style={{ color: pieces >= (i + 1) * 2 ? '#ffd376' : '#666c79' }}>
                ◆
              </Text>
            ))}
          </Text>
        )}
      </View>
      {stats.length > 0 && (
        <View style={ui.footer}>
          {[stats.slice(0, 3), stats.slice(3)]
            .filter((row) => row.length)
            .map((row, i) => (
              <View key={i} style={ui.bonusRow}>
                {row.map(([stat, n]) => (
                  <View key={stat} style={ui.bonus}>
                    <StatIcon stat={stat} size={row.length === 3 ? 10 : 13} />
                    <Text
                      allowFontScaling={false}
                      style={[ui.label, { fontSize: row.length === 3 && size < 88 ? 11 : 12 }]}
                    >
                      {n}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
        </View>
      )}
      {selected && <View pointerEvents="none" style={ui.selected} />}
    </Pressable>
  );
}
