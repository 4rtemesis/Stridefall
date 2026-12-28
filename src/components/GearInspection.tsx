import { Text, View } from 'react-native';
import { accessLevel } from '../dungeon/balance';
import {
  attributeIds,
  enchantingLevel,
  equippedBonuses,
  gearBalance,
  catalogItem,
  ownedItemStats,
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
import { attributes, type previewEquipment, type Progress } from '../dungeon/progression';
import { recipes, rankedEffect } from '../dungeon/runes';
import { Button, frames, StatIcon, ui } from './ArmoryKit';

function ItemColumn({ item, p, label, worn }: { item: Item; p: Progress; label: string; worn: boolean }) {
  const gear = p.gear;
  const { rank, copies = 1, recipe, recipeRank, enchantment } = gear.owned[item.id];
  const bonuses = equippedBonuses(gear);
  const rare = rareSet(item);
  const set = item.set ?? rare;
  const pieces = item.set
    ? (bonuses.counts[item.set] ?? 0)
    : rare
      ? Math.min(2, bonuses.rareCounts.get(rare) ?? 0)
      : 0;
  const pair = item.set ? [[sets[item.set][2], gearBalance.budgets.set] as const] : rareBonus(item);
  return (
    <View style={{ minWidth: 0, gap: 3 }}>
      <Text style={ui.muted}>{label}</Text>
      <Text style={[ui.label, { color: frames[item.rarity] }]}>
        {item.name}
        {rank ? ' +' + rank : ''}
        {!worn && copies > 1 ? ' ×' + copies : ''}
      </Text>
      <Text style={ui.muted}>
        {title(item.rarity)} · {slotNames[item.slot]}
      </Text>
      {ownedItemStats(item, gear.owned[item.id])
        .filter(([, n]) => n)
        .map(([stat, n]) => (
          <View key={stat} style={ui.row}>
            <StatIcon stat={stat} size={14} />
            <Text style={ui.label}>
              {attributes[stat].name} +{n}
            </Text>
          </View>
        ))}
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
          {recipes[recipe].name} · Rank {recipeRank ?? 1} · {rankedEffect(recipe, recipeRank ?? 1)}
        </Text>
      ) : enchantment ? (
        <Text style={ui.muted}>
          Enchantment · +{enchantment.level} {attributes[enchantment.stat].name}
        </Text>
      ) : accessLevel(gear) >= enchantingLevel && !item.retired ? (
        <Text style={ui.muted}>Unenchanted</Text>
      ) : null}
    </View>
  );
}

export function GearInspection({
  p,
  change,
  item,
  target,
  worn,
  choose,
}: {
  p: Progress;
  change?: ReturnType<typeof previewEquipment>;
  item: Item;
  target: Slot;
  worn: boolean;
  choose: (slot: Slot) => void;
}) {
  const gear = p.gear;
  const old = catalogItem(gear.equipped[target] ?? '');
  const triggers =
    change?.changes.flatMap((group) => group.triggers.map((trigger) => ({ group, ...trigger }))) ?? [];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <View style={ui.flex}><ItemColumn item={item} p={p} label={worn ? 'Equipped' : 'Selected'} worn={worn} /></View>
        {!worn && (
          <>
            <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: '#475063' }} />
            <View style={[ui.flex,{gap:4}]}>{old ? (
              <ItemColumn item={old} p={p} label="Equipped" worn />
            ) : (
              <Text style={ui.muted}>Empty {slotNames[target]} slot</Text>
            )}
            </View>
          </>
        )}
      </View>
      {!!change && (
        <>
          <Text style={ui.muted}>If equipped</Text>
          <View style={{ flexDirection: 'row' }}>
            {attributeIds.map(stat => {
              const value = change.deltas.find(delta => delta.stat === stat)?.value ?? 0;
              const label = (value > 0 ? '+' : '') + Number(value.toFixed(1));
              return <View key={stat} accessible accessibilityLabel={attributes[stat].name + ' ' + label}
                style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                <StatIcon stat={stat} size={14} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={[value > 0 ? ui.up : value < 0 ? ui.down : ui.muted, { flexShrink: 1 }]}>{label}</Text>
              </View>;
            })}
          </View>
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
              {value} rank{Math.abs(value) === 1 ? '' : 's'} · {rankedEffect(recipe, value)}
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
