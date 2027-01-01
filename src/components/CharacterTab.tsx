import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import {
  attributeIds,
  equippedBonuses,
  catalogItem,
  portraits,
  setSummary,
  slotNames,
  slotRequirement,
  slotUnlocked,
  title,
  type Attribute,
  type Portrait,
  type Slot,
} from '../dungeon/equipment';
import { formatValue } from '../dungeon/format';
import {
  attributeCap,
  energyRate, resourceName, manaRegen, effectiveAttributes, criticalChance, combatInterval, generatedResource, combatAutoRage, combatRageCapacity, masteryMultiplier, powerMultiplier, attacksPerSecond,
  attributes,
  attributeUnlock,
  levelProgress,
  pendingPoints,
  type Progress,
} from '../dungeon/progression';
import { familiarDamageBonus } from '../dungeon/familiars';
import { wispBalance } from '../dungeon/wisps';
import { artwork, Button, EquipmentTile, faces, StatIcon, ui } from './ArmoryKit';

export type CharacterActions = {
  allocate: (stat: Attribute) => void;
  reset: () => void;
  attributeError: boolean;
};
type Props = CharacterActions & {
  p: Progress;
  height: number;
  clock: number;
  width: number;
  selected?: string;
  dismissInspection: () => void;
  inspect: (id: string) => void;
  replace: (slot: Slot) => void;
  customize: () => void;
};

export function CharacterTab({
  p,
  height,
  clock,
  width,
  selected,
  inspect,
  dismissInspection,
  replace,
  customize,
  allocate,
  reset,
  attributeError,
}: Props) {
  const [detail, show] = useState<Attribute>();
  const { gear } = p;
  const level = levelProgress(p.xp);
  const gearStats = equippedBonuses(gear).stats;
  const stats = effectiveAttributes(p,clock);
  function currentEffect(stat: Attribute) {
    switch(stat) {
      case 'damage': return '+'+formatValue((powerMultiplier(stats.damage)-1)*100)+'% attack damage';
      case 'critical': return formatValue(criticalChance(p,clock))+'% critical chance';
      case 'haste': return (1000/combatInterval(p,clock)).toFixed(2)+' attacks/s (+'+Math.round(100*(attacksPerSecond(stats.haste)/attacksPerSecond(0)-1))+'%)';
      case 'autoRage': return p.classId==='rogue' ? formatValue(energyRate(p,clock))+' energy/s' : p.classId === 'wizard' ? formatValue(manaRegen(p,clock))+' mana / 2s' : formatValue(generatedResource(combatAutoRage(p,clock),p))+' rage per auto';
      case 'familiarDamage': return '+'+formatValue(familiarDamageBonus(stats.familiarDamage))+'% familiar damage';
      case 'abilityPower': return formatValue(masteryMultiplier(stats.abilityPower))+'× potency · '+combatRageCapacity(p,clock)+(' maximum '+resourceName(p).toLowerCase());
    }
  }
  const points = pendingPoints(p);
  const size = Math.max(40, Math.min(86, Math.floor(width * 0.22), Math.floor((height - 370) / 3)));
  const portrait = gear.portrait ?? portraits[0];
  function socket(slot: Slot) {
    const id = gear.equipped[slot];
    const item = id && catalogItem(id);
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
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <View style={ui.row}>
        <Text style={[ui.heading, ui.flex]}>{p.classId==='rogue' ? 'Rogue' : p.classId === 'wizard' ? 'Wizard' : 'Warrior'} · Lv. {level.level}</Text>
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
          {socket('ring')}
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
          {socket('ring2')}
        </View>
      </View>
      <View style={ui.wrap}>
        {Array.from(setSummary(gear, attributes), ([key, set]) => (
          <Text key={key} style={ui.muted} accessibilityLabel={set.name + ', ' + set.pair}>
            {set.name} {set.pieces}/{set.full ? 4 : 2}
          </Text>
        ))}
      </View>
      <View style={ui.row}>
        <Text style={[ui.heading, ui.flex]}>Attributes</Text>
        <Text style={[ui.label, ui.gold]}>
          {level.level < attributeUnlock ? 'Allocate at level ' + attributeUnlock : points + ' available'}
        </Text>
      </View>
      {attributeIds.map((stat) => {
        const rank = p.attributes[stat];
        const bonus = gearStats[stat];
        const expanded = detail === stat;
        const available = points > 0 && rank < attributeCap;
        const name = attributes[stat].name;
        return (
          <View
            key={stat}
            style={[
              ui.panel,
              ui.row,
              { paddingHorizontal: 8, paddingVertical: 0, gap: 0 },
              expanded && ui.chosen,
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={name + ', ' + (rank + bonus) + ', ' + bonus + ' from gear'}
              accessibilityState={{ expanded }}
              onPress={() => {
                dismissInspection();
                show(expanded ? undefined : stat);
              }}
              style={[ui.flex, { justifyContent: 'center', minHeight: expanded ? 52 : detail ? 26 : 32 }]}
            >
              <View style={ui.row}>
                <StatIcon stat={stat} size={18} />
                <Text style={ui.label}>{rank + bonus}</Text>
                {!!bonus && <Text style={ui.gold}>(+{bonus})</Text>}
                {expanded && <Text style={ui.label}>{name}</Text>}
              </View>
              {expanded && (
                <Text style={ui.muted}>
                  {stat === 'abilityPower'
                    ? '+10% ability potency and '+(p.classId==='rogue' ? '+2 maximum energy' : p.classId === 'wizard' ? '+20 maximum mana' : '+5 maximum rage')+' per point'
                    : stat==='autoRage' && p.classId==='rogue' ? '+1 energy per second per point' : stat === 'autoRage' && p.classId === 'wizard' ? '+5 mana per regeneration tick per point'
                    : attributes[stat].bonus + ' per point'}{' · '+currentEffect(stat)}
                </Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Spend one point on ' + name}
              accessibilityState={{ disabled: !available }}
              disabled={!available}
              onPress={() => {
                dismissInspection();
                allocate(stat);
              }}
              style={{ width: 40, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={[ui.heading, !available && { color: '#737b89' }]}>＋</Text>
            </Pressable>
          </View>
        );
      })}
      {attributeError && <Text style={ui.down}>Could not save the attribute. Try again.</Text>}
      {level.level >= attributeUnlock && (
        <Button
          label={'Reset attributes · ' + wispBalance.respecCost + ' Aether'}
          disabled={p.aether < wispBalance.respecCost || !Object.values(p.attributes).some(Boolean)}
          onPress={() => {
            dismissInspection();
            reset();
          }}
        />
      )}
    </View>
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
        Choose a look for your character. Portraits are cosmetic and stay with you through rebirth.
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
