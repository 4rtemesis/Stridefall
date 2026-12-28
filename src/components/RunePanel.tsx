import { attributes } from '../dungeon/progression';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, ui } from './ArmoryKit';
import {
  slotIcons, compatibleRecipe,
  slots,
  slotNames,
  slotUnlocked,
  type Slot,
  catalogItem,
  maxRecipeRank,
  type GearAction,
  type Gear,
} from '../dungeon/equipment';
import {
  colors,
  recipes, rankedEffect,
  runeStyles,
  hoursPerPassiveAttempt,
  stepsPerAttempt,
  type Recipe,
  type Color,
} from '../dungeon/runes';


export function RunePanel({
  act,
  gear,
  units,
  start,
  move,
  exchange,
  shortcut,
}: {
  act: (action: GearAction, id: string) => void;
  gear: Gear;
  units: number;
  start: () => Promise<void>;
  move: (a: number, b: number) => Promise<void>;
  exchange: (from: Color, to: Color) => Promise<void>;
  shortcut?: { slot: Slot };
}) {
  const [tab, setTab] = useState<'Enchant' | 'Rune matching'>('Enchant');
  const [target, setTarget] = useState<Slot>('helmet');
  const [choice, choose] = useState<Recipe>('flurry');
  const [lastShortcut, setLastShortcut] = useState<typeof shortcut>();
  if (shortcut !== lastShortcut) {
    setLastShortcut(shortcut);
    if (shortcut) {
      setTarget(shortcut.slot);
      setTab('Enchant');
      choose(gear.owned[gear.equipped[shortcut.slot] ?? '']?.recipe ?? 'flurry');
    }
  }
  const selectedSlot =
    slotUnlocked(gear, target) && gear.equipped[target]
      ? target
      : slots.find((s) => slotUnlocked(gear, s) && gear.equipped[s]);
  const id = selectedSlot ? (gear.equipped[selectedSlot] ?? '') : '';
  const owned = gear.owned[id];
  const item = catalogItem(id);
  const recipe = recipes[choice];
  const nextRank = owned?.recipe === choice ? (owned.recipeRank ?? 1) + 1 : 1;
  const [selected, select] = useState<number>();
  const [from, setFrom] = useState<Color>('crimson');
  const [to, setTo] = useState<Color>('azure');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const puzzle = gear.puzzle;
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await task();
      setNote('');
    } catch {
      setNote('Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  }
  const button = (label: string, action: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={action}
      style={[s.button, disabled && s.disabled]}
    >
      <Text style={s.white}>{label}</Text>
    </Pressable>
  );
  return (
    <ScrollView contentContainerStyle={s.body}>
      <View style={s.row}>
        {(['Enchant', 'Rune matching'] as const).map((name) => (
          <View key={name}>{button(name, () => setTab(name), tab === name)}</View>
        ))}
      </View>
      <Text style={ui.label}>
        ◈ Stride Shards · {Math.floor(units / stepsPerAttempt)} ·{' '}
        {Math.floor((100 * (units % stepsPerAttempt)) / stepsPerAttempt)}% toward next
      </Text>
      <Text style={ui.label}>
        Earn 1 shard every {hoursPerPassiveAttempt} hours, even offline, plus 1 per{' '}
        {stepsPerAttempt.toLocaleString()} steps. Both fill the same meter.
      </Text>
      <Text style={ui.label}>{colors.map((c) => runeStyles[c][0] + ' ' + gear.runes[c]).join('   ')}</Text>
      {tab === 'Enchant' ? (
        <>
          <Text style={ui.gold}>Choose equipment</Text>
          <View style={ui.row}>
            {slots.map((slot) => (
              <Button
                stretch
                key={slot}
                hint={slotNames[slot]}
                label={slotIcons[slot]}
                active={slot === selectedSlot}
                disabled={!slotUnlocked(gear, slot) || !gear.equipped[slot]}
                onPress={() => {
                  setTarget(slot);
                  choose(gear.owned[gear.equipped[slot]!].recipe ?? 'flurry');
                }}
              />
            ))}
          </View>
          {!owned || !item ? (
            <Text style={ui.label}>Equip an item to enchant it.</Text>
          ) : (
            <>
              <Text style={ui.gold}>
                {catalogItem(id)?.name} ·{' '}
                {owned.recipe
                  ? recipes[owned.recipe].name +
                    ' \u00b7 Rank ' +
                    (owned.recipeRank ?? 1) +
                    '/' +
                    maxRecipeRank
                  : owned.enchantment
                    ? 'Legacy · +' + owned.enchantment.level + ' ' + attributes[owned.enchantment.stat].name
                    : 'Unenchanted'}
              </Text>
              {!!owned.recipe && (
                <Text style={ui.label}>{rankedEffect(owned.recipe, owned.recipeRank ?? 1)}</Text>
              )}
              {(owned.recipe || owned.enchantment) &&
                button('Disenchant', () =>
                  Alert.alert(
                    'Remove this enchantment?',
                    owned.recipe
                      ? 'Recover half of each dust cost, rounded down.'
                      : 'Legacy enchantments do not refund dust.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Remove', style: 'destructive', onPress: () => act('disenchant', id) },
                    ],
                  ),
                )}
              <View style={s.row}>
                {(Object.keys(recipes) as Recipe[]).map((key) => (
                  <View key={key}>{button(Object.keys(recipes[key].cost).map(c=>runeStyles[c as Color][0]).join('')+' '+recipes[key].name, () => choose(key), choice === key || !compatibleRecipe(item,key))}</View>
                ))}
              </View>
              <Text style={ui.label}>
                {choice==='empowered' && !compatibleRecipe(item,choice) ? 'Requires equipment with base attributes' : nextRank > maxRecipeRank
                  ? 'Maximum rank'
                  : 'Next · Rank ' + nextRank + '/10' + ' · ' + rankedEffect(choice, nextRank)}
              </Text>
              <Text style={ui.muted}>
                Rune Dust ·{' '}
                {Object.entries(recipe.cost).map(([c, n]) => (
                  <Text key={c} style={gear.runes[c as Color] < n ? ui.down : ui.label}>
                    {runeStyles[c as Color][0]} {c} {gear.runes[c as Color]}/{n}{' '}
                  </Text>
                ))}
              </Text>
              {button(
                (owned.recipe === choice
                  ? 'Upgrade '
                  : owned.recipe || owned.enchantment
                    ? 'Replace '
                    : 'Apply ') + recipe.name,
                () => {
                  const apply = () => act({ recipe: choice, previous: owned.recipe }, id);
                  if (owned.recipe === choice) apply();
                  else if (owned.recipe || owned.enchantment)
                    Alert.alert('Replace enchantment?', 'Replacing directly gives no dust refund.', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Replace', onPress: apply },
                    ]);
                  else apply();
                },
                !compatibleRecipe(item,choice) || (owned.recipe === choice && (owned.recipeRank ?? 1) >= maxRecipeRank) ||
                  Object.entries(recipe.cost).some(([c, n]) => gear.runes[c as Color] < n),
              )}
            </>
          )}
        </>
      ) : (
        <>
          {puzzle ? (
            <>
              <Text style={ui.label}>{puzzle.moves} moves left · Select two adjacent runes to swap.</Text>
              <View>
                {Array.from({ length: 6 }, (_, row) => (
                  <View key={row} style={s.gridRow}>
                    {puzzle.board.slice(row * 6, row * 6 + 6).map((color, col) => {
                      const i = row * 6 + col;
                      return (
                        <Pressable
                          key={col}
                          accessibilityRole="button"
                          accessibilityLabel={color + ', row ' + (row + 1) + ', column ' + (col + 1)}
                          accessibilityState={{ selected: selected === i }}
                          disabled={busy}
                          style={[
                            s.tile,
                            { backgroundColor: runeStyles[color][1] },
                            selected === i && s.selected,
                          ]}
                          onPress={() => {
                            if (
                              selected === undefined ||
                              Math.abs((i % 6) - (selected % 6)) +
                                Math.abs(row - Math.floor(selected / 6)) !==
                                1
                            ) {
                              select(selected === i ? undefined : i);
                              return;
                            }
                            const a = selected;
                            select(undefined);
                            void run(() => move(a, i));
                          }}
                        >
                          <Text style={s.glyph}>{runeStyles[color][0]}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
              <Text style={ui.label}>
                This board · {colors.map((c) => runeStyles[c][0] + ' ' + puzzle.earned[c]).join('   ')}
              </Text>
            </>
          ) : (
            button('Start · 1 Stride Shard', () => void run(start), units < stepsPerAttempt)
          )}
          {!!note && <Text style={ui.label}>{note}</Text>}
          <Text style={ui.gold}>Transmute</Text>
          <View style={s.row}>
            {button('From ' + from, () => setFrom(colors[(colors.indexOf(from) + 1) % 5]))}
            {button('To ' + to, () => setTo(colors[(colors.indexOf(to) + 1) % 5]))}
            {button(
              'Trade 4 for 1',
              () => void run(() => exchange(from, to)),
              from === to || gear.runes[from] < 4,
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  body: { padding: 16, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  button: { padding: 9, backgroundColor: '#323845', borderRadius: 6 },
  white: { color: 'white' },
  disabled: { opacity: 0.4 },
  gridRow: { flexDirection: 'row' },
  tile: {
    flex: 1,
    aspectRatio: 1,
    margin: 2,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { color: 'white', fontSize: 24, fontWeight: '700' },
  selected: { borderWidth: 4, borderColor: '#161b22' },
});
