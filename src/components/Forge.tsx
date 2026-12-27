import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  conversionOffer,
  craftCost,
  craftIssue,
  fragmentCost,
  fragmentRarities,
  gearBalance,
  rarities,
  rarityUnlocked,
  slotNames,
  slots,
  slotUnlocked,
  title,
  type CraftTarget,
  type FragmentTier,
  type Gear,
  type Slot,
} from '../dungeon/equipment';
import { formatValue } from '../dungeon/format';
import { Button, GearChoice, frames, ui } from './ArmoryKit';

export type ForgeActions = {
  onCraft: (target: CraftTarget, revision: number) => Promise<string | undefined>;
  convert: (tier: FragmentTier, count: number, revision: number) => Promise<void>;
};
export const marks = { uncommon: '▲', rare: '◆', epic: '✦' };
export function Resources({ gear }: { gear: Gear }) {
  return (
    <View style={[ui.row, { flexWrap: 'wrap' }]}>
      <Text accessibilityLabel={gear.scraps + ' scraps'} style={[ui.label, ui.gold]}>
        ⚙︎ {formatValue(gear.scraps)}
      </Text>
      {fragmentRarities.map((r) => (
        <Text
          key={r}
          accessibilityLabel={gear.fragments[r] + ' ' + r + ' fragments'}
          style={[ui.label, { color: frames[r] }]}
        >
          {marks[r]} {formatValue(gear.fragments[r])}
        </Text>
      ))}
    </View>
  );
}

function SlotChoices({ gear, slot, choose }: { gear: Gear; slot: Slot; choose: (slot: Slot) => void }) {
  return (
    <View style={ui.row}>
      {slots
        .filter((s) => s !== 'ring2')
        .map((s) => (
          <GearChoice
            tall
            kind={s}
            disabled={!slotUnlocked(gear, s)}
            key={s}
            selected={s === slot}
            hint={s === 'ring' ? 'Ring' : slotNames[s]}
            onPress={() => choose(s)}
          />
        ))}
    </View>
  );
}

function Exchange({
  gear,
  tier,
  busy,
  submit,
}: {
  gear: Gear;
  tier: FragmentTier;
  busy: boolean;
  submit: (count: number) => void;
}) {
  const { source, available, cost, max, unlocked } = conversionOffer(gear, tier);
  const [requested, request] = useState(1);
  const count = Math.max(1, Math.min(requested, max));
  const label = source === 'scraps' ? 'scraps' : title(source) + ' fragments';
  const glyph = source === 'scraps' ? '⚙︎' : marks[source];
  return (
    <View style={ui.panel}>
      <Text style={ui.label}>
        <Text style={{ color: source === 'scraps' ? '#eac079' : frames[source] }}>
          {glyph} {count * cost} {label}
        </Text>{' '}
        →{' '}
        <Text style={{ color: frames[tier] }}>
          {marks[tier]} {count} {title(tier)}
        </Text>
      </Text>
      <Text style={ui.muted}>
        {available} available
        {!unlocked
          ? ' · Unlock at Dungeon ' + gearBalance.rarityDungeons[rarities.indexOf(tier)]
          : max
            ? ' · ' + (available - count * cost) + ' remaining'
            : ' · Need ' + (cost - available) + ' more'}
      </Text>
      <View style={[ui.wrap, { justifyContent: 'space-between' }]}>
        <Button
          label="−"
          hint={'Fewer ' + tier + ' conversions'}
          disabled={count <= 1 || busy}
          onPress={() => request(count - 1)}
        />
        <Text style={ui.label}>{count}</Text>
        <Button
          label="＋"
          hint={'More ' + tier + ' conversions'}
          disabled={count >= max || busy}
          onPress={() => request(count + 1)}
        />
        <Button
          label="MAX"
          hint={'Maximum ' + tier + ' conversions'}
          disabled={!max || busy}
          onPress={() => request(max)}
        />
        <Button
          label="Convert"
          hint={'Convert to ' + tier}
          primary
          disabled={!max || busy}
          onPress={() => {
            submit(count);
            request(1);
          }}
        />
      </View>
    </View>
  );
}

export function Forge({
  gear,
  target,
  change,
  busy,
  make,
  exchange,
}: {
  gear: Gear;
  target: CraftTarget;
  change: (target: CraftTarget) => void;
  busy: boolean;
  make: () => void;
  exchange: (tier: FragmentTier, count: number) => void;
}) {
  const [bulk, toggle] = useState<FragmentTier>();
  const { slot, rarity } = target;
  const issue = craftIssue(gear, target);
  return (
    <View style={ui.stack}>
      <View style={ui.row}>
        {fragmentRarities.map((tier) => {
          const { source, cost, unlocked } = conversionOffer(gear, tier);
          return (
            <Button
              stretch
              key={tier}
              label={(source === 'scraps' ? '⚙' : marks[source]) + cost + ' → 1' + marks[tier]}
              hint={'Convert to ' + tier + ' fragments'}
              active={bulk === tier}
              disabled={!unlocked}
              onPress={() => toggle(bulk === tier ? undefined : tier)}
            />
          );
        })}
      </View>
      {bulk && <Exchange key={bulk} gear={gear} tier={bulk} busy={busy} submit={(n) => exchange(bulk, n)} />}
      <Text style={ui.label}>Available resources</Text>
      <Resources gear={gear} />
      <Text style={ui.label}>Equipment slot</Text>
      <SlotChoices gear={gear} slot={slot} choose={(s) => change({ ...target, slot: s })} />
      <Text style={ui.label}>Rarity</Text>
      <View style={ui.row}>
        {rarities.map((r, i) => {
          const open = rarityUnlocked(gear, r);
          return (
            <GearChoice
              tall
              kind={r}
              key={r}
              selected={rarity === r}
              hint={title(r) + (open ? '' : ' · Dungeon ' + gearBalance.rarityDungeons[i])}
              disabled={!open}
              onPress={() => change({ ...target, rarity: r })}
            />
          );
        })}
      </View>
      <View style={[ui.panel, ui.row]}>
        <View style={[ui.flex, { gap: 4 }]}>
          <Text style={ui.gold}>Materials</Text>
          <View style={ui.wrap}>
            <Text
              accessibilityLabel={craftCost(target) + ' scraps required'}
              style={gear.scraps < craftCost(target) ? ui.down : ui.label}
            >
              ⚙ {formatValue(craftCost(target))}
            </Text>
            {rarity !== 'common' && (
              <Text
                accessibilityLabel={fragmentCost(rarity) + ' ' + rarity + ' fragments required'}
                style={{ color: gear.fragments[rarity] < fragmentCost(rarity) ? '#ff918a' : frames[rarity] }}
              >
                {marks[rarity]} {formatValue(fragmentCost(rarity))}
              </Text>
            )}
          </View>
          {!!issue && <Text style={ui.down}>{issue}</Text>}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Craft"
          disabled={busy || !!issue}
          accessibilityState={{ disabled: busy || !!issue }}
          onPress={make}
          style={[ui.button, ui.action, { width: 64, height: 64 }, (busy || !!issue) && ui.faded]}
        >
          <Text style={[ui.label, ui.dark]}>Craft</Text>
        </Pressable>
      </View>
    </View>
  );
}
