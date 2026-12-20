import { Text, View } from 'react-native';
import { accessLevel } from '../dungeon/balance';
import {
  enchantingLevel,
  equippedBonuses,
  gearBalance,
  itemById,
  itemStats,
  rareBonus,
  rareSet,
  rings,
  sets,
  slotNames,
  slotUnlocked,
  title,
  type Item,
  type Slot,
} from '../dungeon/equipment';
import { attributes, previewEquipment, type Progress } from '../dungeon/progression';
import { recipes } from '../dungeon/runes';
import { Button, EquipmentTile, frames, StatIcon, ui } from './ArmoryKit';

export function GearInspection({
  p,
  clock,
  item,
  target,
  worn,
  choose,
}: {
  p: Progress;
  clock: number;
  item: Item;
  target: Slot;
  worn: boolean;
  choose: (slot: Slot) => void;
}) {
  const gear = p.gear;
  const { rank, variation, copies = 1, recipe, recipeRank, enchantment } = gear.owned[item.id];
  const bonuses = equippedBonuses(gear);
  const rare = rareSet(item);
  const set = item.set ?? rare;
  const pieces = item.set
    ? (bonuses.counts[item.set] ?? 0)
    : rare
      ? Math.min(2, bonuses.rareCounts.get(rare) ?? 0)
      : 0;
  const pair = item.set ? [[sets[item.set][2], gearBalance.budgets.set] as const] : rareBonus(item);
  const change =
    !worn && !item.retired && slotUnlocked(gear, target) ? previewEquipment(p, item, target, clock) : null;
  const old = itemById.get(gear.equipped[target] ?? '');
  const triggers =
    change?.changes.flatMap((group) => group.triggers.map((trigger) => ({ group, ...trigger }))) ?? [];
  return (
    <View style={{ gap: 9 }}>
      <View style={ui.row}>
        <EquipmentTile size={78} gear={gear} item={item} worn={worn} />
        <View style={ui.flex}>
          <Text style={[ui.heading, { color: frames[item.rarity] }]}>
            {item.name}
            {rank ? ' +' + rank : ''}
            {copies > 1 ? ' ×' + copies : ''}
          </Text>
          <Text style={ui.muted}>
            {title(item.rarity)} · {slotNames[target]}
            {worn ? ' · Equipped' : ''}
          </Text>
          <View style={ui.wrap}>
            {itemStats(item, rank, variation)
              .filter(([, n]) => n)
              .map(([key, n]) => (
                <View key={key} style={ui.row}>
                  <StatIcon stat={key} size={14} />
                  <Text style={ui.label}>
                    {attributes[key].name} +{n}
                  </Text>
                </View>
              ))}
          </View>
        </View>
      </View>
      {item.ring && <Text style={ui.label}>{rings[item.ring].description}</Text>}
      {set && (
        <View style={ui.panel}>
          <Text style={ui.gold}>
            {item.set ? title(item.set) : item.name.slice(0, item.name.lastIndexOf(' '))} · {pieces}/
            {item.set ? 4 : 2} equipped
          </Text>
          <Text style={[ui.muted, pieces >= 2 && ui.gold]}>
            ◆ 2 pieces · {pair.map(([stat, n]) => '+' + n + ' ' + attributes[stat].name).join(' · ')}
          </Text>
          {item.set && (
            <Text style={[ui.muted, pieces >= 4 && ui.gold]}>◆ 4 pieces · {sets[item.set][3]}</Text>
          )}
        </View>
      )}
      {recipe ? (
        <Text style={ui.muted}>
          {recipes[recipe].name} · Rank {recipeRank ?? 1} · {recipes[recipe].description}
        </Text>
      ) : enchantment ? (
        <Text style={ui.muted}>
          Enchantment · +{enchantment.level} {attributes[enchantment.stat].name}
        </Text>
      ) : accessLevel(gear) >= enchantingLevel && !item.retired ? (
        <Text style={ui.muted}>Unenchanted</Text>
      ) : null}
      {!!change && (
        <>
          {item.ring && slotUnlocked(gear, 'ring2') && (
            <View style={ui.row}>
              {(['ring', 'ring2'] as const).map((slot) => (
                <Button
                  stretch
                  key={slot}
                  label={slotNames[slot]}
                  active={target === slot}
                  onPress={() => choose(slot)}
                />
              ))}
            </View>
          )}
          <Text style={ui.label}>Changes if equipped</Text>
          <Text style={ui.muted}>{old ? 'Replaces ' + old.name : 'Fills an empty slot'}</Text>
          <View style={ui.wrap}>
            {change.deltas.map(({ stat, value }) => (
              <View key={stat} style={ui.row}>
                <StatIcon stat={stat} size={14} />
                <Text style={value > 0 ? ui.up : ui.down}>
                  {attributes[stat].name} {value > 0 ? '+' : ''}
                  {value}
                </Text>
              </View>
            ))}
          </View>
          {triggers.map(({ group, effect, threshold, gained }) => {
            return (
              <Text key={group.name + effect} style={gained ? ui.up : ui.down}>
                {group.name} · {threshold}-piece {gained ? 'gained' : 'lost'} · {effect}
              </Text>
            );
          })}
          {change.effects.map(({ recipe, value }) => (
            <Text key={recipe} style={value > 0 ? ui.up : ui.down}>
              {recipes[recipe].name} {value > 0 ? '+' : ''}
              {value} rank{Math.abs(value) === 1 ? '' : 's'} · {recipes[recipe].description}
            </Text>
          ))}
          {change.unique.map(({ ring, gained }) => (
            <Text key={ring} style={gained ? ui.up : ui.down}>
              {gained ? 'Gain' : 'Lose'} {rings[ring].name} · {rings[ring].description}
            </Text>
          ))}
          {!change.deltas.length && !triggers.length && !change.effects.length && !change.unique.length && (
            <Text style={ui.muted}>No change to attributes or effects.</Text>
          )}
        </>
      )}
    </View>
  );
}
