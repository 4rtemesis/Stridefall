import { scrapReward } from '../dungeon/balance';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { familiars, type FamiliarId } from '../dungeon/familiars';
import {
  award,
  away,
  buffs,
  buffDescription,
  expeditionRules as rules,
  minute,
  share,
  successChance,
  teamStats,
  traits,
  unspent,
  xpNeeded,
  type Mission,
  type Reward,
  type Roster,
} from '../dungeon/expeditions';
import type { Progress } from '../dungeon/progression';
import type { ExpeditionAction } from '../dungeon/save';

export function timeLeft(ms: number) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return s >= 3600
    ? Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm'
    : s >= 60
      ? Math.floor(s / 60) + 'm ' + (s % 60) + 's'
      : s + 's';
}
const name = (id: FamiliarId) => familiars.find((f) => f.id === id)!.name;
const reward = (r: Reward) => {
  switch (r.kind) {
    case 'buff':
      return buffs[r.buff][0] + ' · ' + buffDescription(r.buff) + ' · ' + r.amount + ' min';
    case 'essence':
      return 'Essence · ' + r.amount + '% of next infusion price at claim';
    case 'shards':
      return r.amount + ' Stride Shard';
    case 'dust':
      return r.amount + ' ' + r.color + ' dust';
    case 'xp':
      return '+' + r.amount + ' bonus Proficiency XP';
    case 'scraps':
      return scrapReward(r.amount) + ' scraps';
    default:
      return r.amount + ' Aether';
  }
};
function Button({ label, run, disabled = false }: { label: string; run: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={run}
      style={[s.button, disabled && { opacity: 0.5 }]}
    >
      <Text style={s.white}>{label}</Text>
    </Pressable>
  );
}
export function Proficiency({ roster, id }: { roster: Roster; id: FamiliarId }) {
  const t = roster[id],
    rank = t?.rank ?? 0,
    stats = teamStats(roster, [id]);
  return (
    <>
      <Text style={s.strong}>
        Proficiency {rank} · {rank === rules.maxRank ? 'Max' : (t?.xp ?? 0) + ' / ' + xpNeeded(rank) + ' XP'}{' '}
        · {unspent(t)} points
      </Text>
      <Text style={s.muted}>
        +{rules.damagePercent * rank}% DPS · −{rules.discountPercent * rank}% level costs
      </Text>
      <Text style={s.muted}>{traits.map((k) => k + ' ' + stats[k]).join(' · ')}</Text>
    </>
  );
}
function Details({ m, now }: { m: Mission; now: number }) {
  return (
    <>
      <View style={s.row}>
        <Text style={s.strong}>{m.name}</Text>
        <Text style={s.tag}>{rules.difficulty[m.difficulty]}</Text>
      </View>
      <Text>{m.description}</Text>
      <Text style={s.strong}>
        {traits
          .filter((k) => m.needs[k])
          .map((k) => k + ' ' + m.needs[k])
          .join(' · ')}
      </Text>
      <Text style={s.muted}>
        {timeLeft(m.minutes * minute)} trip · Accept within {timeLeft(m.deadline - now)}
      </Text>
      <Text style={s.gain}>
        {m.xp} Proficiency XP · {reward(m.reward)}
      </Text>
    </>
  );
}
export function Expeditions({
  p,
  now,
  act,
  close,
  error,
}: {
  p: Progress;
  now: number;
  act: (a: ExpeditionAction) => Promise<void>;
  close: () => void;
  error: string;
}) {
  const [tab, setTab] = useState(0);
  const [selected, setSelected] = useState<number>();
  const [team, setTeam] = useState<FamiliarId[]>([]);
  const [busy, setBusy] = useState(false);
  const b = p.expeditions;
  if (!b) return null;
  const roster = b.roster;
  const m = b.offers.find((o) => o.id === selected && o.deadline > now);
  const total = teamStats(roster, team);
  const ready = b.jobs.filter((j) => j.end <= now);
  const spare = Object.values(roster).reduce((n, t) => n + unspent(t), 0);
  const jobs = [...ready, ...b.jobs.filter((j) => j.end > now)];
  const change = (i: number) => {
    setSelected(undefined);
    setTeam([]);
    setTab(i);
  };
  async function run(a: ExpeditionAction) {
    if (busy) return;
    setBusy(true);
    try {
      await act(a);
      if (a.type === 'dispatch') change(1);
    } catch {
      /* The parent displays the transaction error. */
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal visible animationType="slide" onRequestClose={() => (m ? change(0) : close())}>
      <SafeAreaView style={s.screen}>
        <View style={s.row}>
          <Text style={s.title}>Expeditions</Text>
          <Button label="Close" run={close} />
        </View>
        <View style={s.row}>
          {[
            'Board',
            'Trips · ' + jobs.length + (ready.length ? ' !' : ''),
            'Roster' + (spare ? ' · ' + spare : ''),
          ].map((label, i) => (
            <Button key={i} label={label} disabled={tab === i && !m} run={() => change(i)} />
          ))}
        </View>
        {!!error && <Text style={s.warn}>{error}</Text>}
        {m && (
          <View style={s.card}>
            <Text style={s.strong}>
              {m.name} · {successChance(m, roster, team)}% success
            </Text>
            <Text>{team.length ? team.map(name).join(' + ') : 'Choose 1–3 familiars'}</Text>
            <View style={s.row}>
              {traits
                .filter((k) => m.needs[k])
                .map((k) => (
                  <Text key={k} style={total[k] >= m.needs[k]! ? s.gain : s.warn}>
                    {k} {total[k]}/{m.needs[k]} {total[k] >= m.needs[k]! ? '✓' : 'short'}
                  </Text>
                ))}
            </View>
            {!!team.length && (
              <Text>
                Each gets {share(m, team.length, true)} XP on success · {share(m, team.length, false)} on
                failure
              </Text>
            )}
            <View style={s.row}>
              <Button label="Back" run={() => change(0)} />
              <Button
                label={'Dispatch · ' + timeLeft(m.minutes * minute)}
                disabled={!team.length || busy}
                run={() => void run({ type: 'dispatch', id: m.id, team })}
              />
            </View>
          </View>
        )}
        <ScrollView key={m?.id ?? 'tab' + tab} contentContainerStyle={s.list}>
          {tab === 0 && !m && (
            <>
              <Text style={s.muted}>
                Split XP evenly. Meet every requirement to guarantee success. Dispatched familiars keep
                fighting.
              </Text>
              {b.offers
                .filter((o) => o.deadline > now)
                .map((o) => (
                  <Pressable
                    accessibilityRole="button"
                    key={o.id}
                    style={s.card}
                    onPress={() => {
                      setSelected(o.id);
                      setTeam([]);
                    }}
                  >
                    <Details m={o} now={now} />
                    <Text style={s.link}>Choose team →</Text>
                  </Pressable>
                ))}
              {b.refill.some((t) => t > now) && (
                <Text style={s.muted}>
                  Next opening in {timeLeft(Math.min(...b.refill.filter((t) => t > now)) - now)}
                </Text>
              )}
            </>
          )}
          {tab === 1 && (
            <>
              {!jobs.length && <Text>No active trips. Choose a mission on the board.</Text>}
              {jobs.map((j) => {
                const done = now >= j.end,
                  xp = share(j, j.team.length, j.success);
                return (
                  <View key={j.id} style={s.card}>
                    <Text style={s.strong}>
                      {j.name} · {done ? (j.success ? 'Success' : 'Failed') : timeLeft(j.end - now) + ' left'}
                    </Text>
                    <Text>{j.team.map(name).join(' · ')}</Text>
                    {done ? (
                      <>
                        {j.team.map((id) => {
                          const rank = roster[id]?.rank ?? 0,
                            next = award(roster[id], xp);
                          return (
                            <Text key={id} style={s.gain}>
                              {name(id)} · {rank === rules.maxRank ? 'Max rank' : '+' + xp + ' XP'}
                              {next.rank > rank ? ' · Rank ' + rank + ' → ' + next.rank : ''}
                            </Text>
                          );
                        })}
                        {j.success && <Text>{reward(j.reward)}</Text>}
                        <Button
                          label="Claim"
                          disabled={busy}
                          run={() => void run({ type: 'claim', id: j.id })}
                        />
                      </>
                    ) : (
                      <>
                        <View style={s.track}>
                          <View
                            style={[
                              s.fill,
                              {
                                width: ((100 * Math.max(0, now - j.start)) / (j.end - j.start) +
                                  '%') as `${number}%`,
                              },
                            ]}
                          />
                        </View>
                        <Text>
                          {j.chance}% success · {j.xp} XP · {reward(j.reward)}
                        </Text>
                      </>
                    )}
                  </View>
                );
              })}
            </>
          )}
          {(m || tab === 2) && (
            <>
              {m ? (
                <Details m={m} now={now} />
              ) : (
                <Text style={s.muted}>
                  Proficiency survives rebirth. Earn one point per rank through rank 10. Each trait caps at
                  10. Spend points below.
                </Text>
              )}
              {m && !!team.length && (
                <Text style={s.strong}>Team · {traits.map((k) => k + ' ' + total[k]).join(' · ')}</Text>
              )}
              {familiars.map((f) => {
                const id = f.id,
                  t = roster[id],
                  job = away(b, id, now),
                  level = p.familiars[id]?.level ?? 0;
                const picked = team.includes(id),
                  locked = !level || !!job;
                const stats = teamStats(roster, [id]);
                return (
                  <View key={id} style={[s.card, picked && s.chosen]}>
                    <View style={s.row}>
                      <Text style={s.strong}>
                        {f.glyph} {f.name} · {level ? 'Lv. ' + level : 'Locked this run'}
                      </Text>
                      {m && !locked && (
                        <Button
                          label={picked ? 'Remove' : 'Add'}
                          disabled={!picked && team.length >= rules.teamLimit}
                          run={() => setTeam(picked ? team.filter((x) => x !== id) : [...team, id])}
                        />
                      )}
                    </View>
                    {job && <Text style={s.warn}>Away · {timeLeft(job.end - now)}</Text>}
                    <Proficiency roster={roster} id={id} />
                    {tab === 2 && unspent(t) > 0 && (
                      <View style={s.row}>
                        {traits.map((key) => (
                          <Button
                            key={key}
                            label={key + ' +'}
                            disabled={busy || stats[key] >= rules.cap}
                            run={() => void run({ type: 'allocate', familiar: id, key })}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 14, gap: 8, backgroundColor: '#f3f6ef' },
  title: { fontSize: 22, fontWeight: '800', color: '#182c24' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
    flexWrap: 'wrap',
  },
  list: { gap: 9, paddingBottom: 40 },
  card: {
    padding: 11,
    borderRadius: 11,
    backgroundColor: '#fff',
    gap: 5,
    borderWidth: 1,
    borderColor: '#d2ded6',
  },
  chosen: { backgroundColor: '#e1f4e9', borderColor: '#16735c' },
  strong: { fontSize: 15, fontWeight: '700', color: '#17372c' },
  muted: { color: '#46534c', fontSize: 13 },
  gain: { color: '#166347', fontWeight: '600' },
  warn: { color: '#963717' },
  link: { fontWeight: '700', color: '#195d88' },
  tag: { color: '#385744', backgroundColor: '#e8f1ea', borderRadius: 5, padding: 4 },
  button: {
    paddingHorizontal: 10,
    minHeight: 40,
    borderRadius: 7,
    backgroundColor: '#135544',
    justifyContent: 'center',
  },
  white: { color: 'white', fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#dfebe1' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#258465' },
});
