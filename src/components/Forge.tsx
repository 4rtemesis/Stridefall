import { useState } from 'react';
import { Text, View } from 'react-native';
import {
  conversionOffer,
  craftCost,
  craftIssue,
  fragmentCost,
  fragmentRarities,
  gearBalance,
  itemById,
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
import { Button, EquipmentTile, frames, ui } from './ArmoryKit';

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
    <View style={ui.wrap}>
      {slots
        .filter((s) => slotUnlocked(gear, s) && s !== 'ring2')
        .map((s) => (
          <Button
            key={s}
            active={s === slot}
            label={s === 'ring' ? 'Ring' : slotNames[s]}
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
  result,
  inspect,
  busy,
  make,
  exchange,
}: {
  gear: Gear;
  target: CraftTarget;
  change: (target: CraftTarget) => void;
  result?: string;
  inspect: (id: string) => void;
  busy: boolean;
  make: () => void;
  exchange: (tier: FragmentTier, count: number) => void;
}) {
  const [converting, toggle] = useState(false);
  const { slot, rarity } = target;
  const issue = craftIssue(gear, target);
  const item = result && gear.owned[result] && itemById.get(result);
  return (
    <View style={ui.stack}>
      <View style={ui.row}>
        <Button stretch active={!converting} label="Craft Equipment" onPress={() => toggle(false)} />
        <Button stretch active={converting} label="Convert Fragments" onPress={() => toggle(true)} />
      </View>
      <Resources gear={gear} />
      {converting ? (
        fragmentRarities.map((tier) => (
          <Exchange key={tier} gear={gear} tier={tier} busy={busy} submit={(n) => exchange(tier, n)} />
        ))
      ) : (
        <>
          {item && (
            <View style={[ui.panel, ui.row]}>
              <EquipmentTile gear={gear} item={item} size={76} onPress={() => inspect(item.id)} />
              <View style={ui.flex}>
                <Text style={ui.gold}>Crafted</Text>
                <Text style={ui.label}>{item.name}</Text>
              </View>
              <Button label="Inspect" onPress={() => inspect(item.id)} />
            </View>
          )}
          <Text style={ui.label}>Equipment slot</Text>
          <SlotChoices gear={gear} slot={slot} choose={(s) => change({ ...target, slot: s })} />
          <Text style={ui.label}>Rarity</Text>
          <View style={ui.wrap}>
            {rarities.map((r, i) => {
              const open = rarityUnlocked(gear, r);
              return (
                <Button
                  key={r}
                  active={rarity === r}
                  label={title(r) + (open ? '' : ' · Dungeon ' + gearBalance.rarityDungeons[i])}
                  disabled={!open}
                  onPress={() => change({ ...target, rarity: r })}
                />
              );
            })}
          </View>
          <View style={ui.panel}>
            <Text style={ui.label}>
              ⚙︎ {craftCost(target)} scraps · {gear.scraps.toLocaleString()} held
            </Text>
            {rarity !== 'common' && (
              <Text style={{ color: frames[rarity] }}>
                {marks[rarity]} {fragmentCost(rarity)} {title(rarity)} fragments · {gear.fragments[rarity]}{' '}
                held
              </Text>
            )}
            <Text style={ui.muted}>
              Attributes, ring effects and set membership are random within the chosen slot and rarity.
            </Text>
            {!!issue && <Text style={ui.down}>{issue}</Text>}
            <Button
              primary
              label={'Craft ' + title(rarity) + ' ' + (slot === 'ring2' ? 'ring' : slot)}
              disabled={busy || !!issue}
              onPress={make}
            />
          </View>
        </>
      )}
    </View>
  );
}
