import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import {
  attributeIds,
  equippedBonuses,
  itemById,
  portraits,
  slotNames,
  slotRequirement,
  slotUnlocked,
  title,
  type Attribute,
  type Portrait,
  type Slot,
  type Stats,
} from '../dungeon/equipment';
import { formatValue } from '../dungeon/format';
import {
  attributeCap,
  attributes,
  attributeUnlock,
  levelProgress,
  pendingPoints,
  rageCapacity,
  specialization,
  type Progress,
} from '../dungeon/progression';
import { wispBalance } from '../dungeon/wisps';
import { artwork, Button, EquipmentTile, faces, StatIcon, ui } from './ArmoryKit';

export type CharacterActions = {
  allocate: (stat: Attribute) => void;
  reset: () => void;
  attributeError: boolean;
  effect: (stat: Attribute, rank: number, progress: Progress, clock: number) => string;
};
type Props = CharacterActions & {
  p: Progress;
  clock: number;
  width: number;
  values: Stats;
  selected?: string;
  inspect: (id: string) => void;
  replace: (slot: Slot) => void;
  customize: () => void;
};

export function CharacterTab({
  p,
  clock,
  width,
  values,
  selected,
  inspect,
  replace,
  customize,
  allocate,
  reset,
  effect,
  attributeError,
}: Props) {
  const [detail, show] = useState<Attribute>();
  const { gear } = p;
  const level = levelProgress(p.xp);
  const gearStats = equippedBonuses(gear).stats;
  const points = pendingPoints(p);
  const size = Math.min(96, Math.floor(width * 0.245));
  const portrait = gear.portrait ?? portraits[0];
  function socket(slot: Slot) {
    const id = gear.equipped[slot];
    const item = id && itemById.get(id);
    const open = slotUnlocked(gear, slot);
    if (item && open)
      return (
        <EquipmentTile
          key={slot}
          item={item}
          gear={gear}
          worn
          size={size}
          selected={selected === id}
          onPress={() => inspect(item.id)}
        />
      );
    return (
      <Pressable
        key={slot}
        disabled={!open}
        accessibilityRole="button"
        accessibilityLabel={
          slotNames[slot] + (open ? ' empty, find equipment' : ' unlocks at Legacy ' + slotRequirement(slot))
        }
        onPress={() => replace(slot)}
        style={[ui.tile, { width: size, borderColor: '#43495a', backgroundColor: '#181d29' }]}
      >
        <Image
          source={artwork[slot]}
          resizeMode="contain"
          style={{ width: '55%', height: '55%', opacity: open ? 0.38 : 0.15 }}
        />
        <Text numberOfLines={1} adjustsFontSizeToFit style={ui.muted}>
          {open ? slotNames[slot] : 'Legacy ' + slotRequirement(slot)}
        </Text>
      </Pressable>
    );
  }
  const rings = slotUnlocked(gear, 'ring');
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ui.stack}>
      <View style={ui.row}>
        <Text style={[ui.heading, ui.flex]}>Warrior · Lv. {level.level}</Text>
        <Text style={ui.muted}>
          {formatValue(level.xp)} / {formatValue(level.required)} XP
        </Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Level progress"
        accessibilityValue={{ min: 0, max: level.required, now: level.xp }}
        style={{ height: 7, backgroundColor: '#343444', borderRadius: 4, overflow: 'hidden' }}
      >
        <View
          style={{
            height: 7,
            width: ((100 * level.xp) / level.required + '%') as `${number}%`,
            backgroundColor: '#efbc69',
          }}
        />
      </View>
      <View style={[ui.row, { gap: 10 }]}>
        <View style={{ gap: 6 }}>
          {socket('helmet')}
          {socket('chestguard')}
          {rings && socket('ring')}
        </View>
        <View
          style={[
            ui.flex,
            {
              alignItems: 'center',
              justifyContent: 'center',
              alignSelf: 'stretch',
              backgroundColor: '#1e2130',
              borderRadius: 10,
              borderWidth: 1,
              borderColor: '#554936',
              overflow: 'hidden',
            },
          ]}
        >
          <View
            style={{
              position: 'absolute',
              width: '82%',
              aspectRatio: 1,
              borderRadius: 180,
              backgroundColor: '#42332c',
              borderWidth: 2,
              borderColor: '#856340',
            }}
          />
          <Image
            accessibilityLabel={title(portrait) + ' portrait'}
            source={faces[portrait]}
            resizeMode="contain"
            style={{ width: '98%', height: '88%', position: 'absolute' }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose portrait"
            onPress={customize}
            style={[
              ui.button,
              { position: 'absolute', bottom: 4, right: 4, minWidth: 42, borderColor: '#b49155' },
            ]}
          >
            <Text style={ui.heading}>✎</Text>
          </Pressable>
        </View>
        <View style={{ gap: 6 }}>
          {socket('legguards')}
          {socket('boots')}
          {rings && socket('ring2')}
        </View>
      </View>
      <View style={ui.row}>
        <Text style={[ui.heading, ui.flex]}>Attributes</Text>
        <Text style={[ui.label, ui.gold]}>
          {level.level < attributeUnlock ? 'Allocate at level ' + attributeUnlock : points + ' available'}
        </Text>
      </View>
      {attributeIds.map((stat) => {
        const rank = p.attributes[stat],
          bonus = values[stat] - rank;
        const next = { ...p, attributes: { ...p.attributes, [stat]: rank + 1 } };
        const expanded = detail === stat;
        return (
          <View key={stat} style={[ui.panel, { paddingVertical: 4 }, expanded && { borderColor: '#a5804e' }]}>
            <View style={ui.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => show(expanded ? undefined : stat)}
                style={[ui.flex, ui.row, { minHeight: 44 }]}
              >
                <StatIcon stat={stat} size={20} />
                <View style={ui.flex}>
                  <Text style={ui.label}>{attributes[stat].name}</Text>
                  <Text style={ui.muted}>
                    {rank} allocated · +{bonus} bonus
                  </Text>
                </View>
                <Text style={ui.heading}>{values[stat]}</Text>
                <Text style={ui.muted}>{expanded ? '−' : '›'}</Text>
              </Pressable>
              {points > 0 && (
                <Button
                  label="＋"
                  hint={'Spend one point on ' + attributes[stat].name}
                  primary
                  disabled={rank >= attributeCap}
                  onPress={() => allocate(stat)}
                />
              )}
            </View>
            {expanded && (
              <View style={{ gap: 5, paddingBottom: 8 }}>
                <Text style={ui.muted}>
                  {rank}/{attributeCap} allocated + {gearStats[stat]} equipment + {bonus - gearStats[stat]}{' '}
                  temporary
                </Text>
                <Text style={ui.muted}>{attributes[stat].bonus}</Text>
                <Text style={ui.label}>
                  {effect(stat, values[stat], p, clock)}
                  {rank < attributeCap ? ' → ' + effect(stat, values[stat] + 1, next, clock) : ' · Max'}
                  {stat === 'haste' ? ' per attack' : ''}
                  {stat === 'abilityPower' ? ' · ' + rageCapacity(values[stat]) + ' max rage' : ''}
                </Text>
                {specialization[stat].map((description, i) => {
                  const threshold = (i + 1) * 25;
                  return (
                    <Text key={description} style={[ui.muted, rank >= threshold && ui.gold]}>
                      {rank >= threshold ? '◆' : '◇'} {Math.min(threshold, rank)}/{threshold} · {description}
                    </Text>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
      {!rings && <Text style={ui.muted}>Ring slots unlock at Legacy 1 and 3.</Text>}
      {attributeError && <Text style={ui.down}>Could not save the attribute. Try again.</Text>}
      {level.level >= attributeUnlock && (
        <Button
          label={'Reset attributes · ' + wispBalance.respecCost + ' Aether'}
          disabled={p.aether < wispBalance.respecCost || !Object.values(p.attributes).some(Boolean)}
          onPress={reset}
        />
      )}
    </ScrollView>
  );
}

export function PortraitChooser({
  current,
  pick,
}: {
  current?: Portrait;
  pick: (portrait: Portrait) => void;
}) {
  return (
    <View style={ui.stack}>
      <Text style={ui.muted}>
        Choose a look for your Warrior. Portraits are cosmetic and stay with you through rebirth.
      </Text>
      <View style={[ui.wrap, { justifyContent: 'center' }]}>
        {portraits.map((id) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: (current ?? portraits[0]) === id }}
            key={id}
            onPress={() => pick(id)}
            style={[
              ui.panel,
              { width: '46%', alignItems: 'center' },
              (current ?? portraits[0]) === id && ui.chosen,
            ]}
          >
            <Image source={faces[id]} style={{ width: '80%', aspectRatio: 1 }} />
            <Text style={ui.label}>{title(id)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
