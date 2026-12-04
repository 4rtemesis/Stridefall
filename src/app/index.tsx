import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, AppState, BackHandler, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openHealthConnectSettings } from 'react-native-health-connect';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hollowStair } from '../dungeon/definition';
import { abilities, attackDamage, currentEncounter, getLevel, maxRage, previewUpgrade, ultimateDamage, upgradeCost, upgrades, xpPerLevel, type Ability, type Attack, type Progress, type Upgrade } from '../dungeon/progression';
import { attack, loadDungeon, purchaseUpgrade, replayDungeon, resetDungeon } from '../dungeon/save';
import { healthConnect } from '../steps/healthConnect';
import { createMockStepProvider } from '../steps/mock';
import { syncSteps, type StepSnapshot } from '../steps/sync';

const mock = __DEV__ && process.env.EXPO_PUBLIC_STEP_PROVIDER === 'mock'
  ? createMockStepProvider()
  : null;
const provider = mock?.provider ?? healthConnect;
const stepSyncInterval = 60_000;
const upgradeOptions = Object.keys(upgrades) as Upgrade[];
const abilityOptions = Object.keys(abilities) as Ability[];
const compactSteps = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const damageDuration = 500;
const rewardDuration = 3000;
export default function DungeonScreen() {
  const [connection, setConnection] = useState<StepSnapshot['connection'] | null>(null);
  const [charge, setCharge] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [message, setMessage] = useState('');
  const [damageShown, setDamageShown] = useState<{ id: number; damage: number; critical: boolean } | null>(null);
  const [rewardShown, setRewardShown] = useState<{ id: number; xp: number; gold: number } | null>(null);
  const feedbackId = useRef(0);
  const damageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const rewardTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopError, setShopError] = useState(false);
  const [clock, setClock] = useState(Date.now);
  const syncPending = useRef(false);
  const ultimatePending = useRef(false);

  const synchronize = useCallback(async (requestAccess = false) => {
    if (syncPending.current || (Platform.OS !== 'android' && !mock)) return;
    syncPending.current = true;
    setSyncing(true);
    setSyncError(false);
    try {
      const result = await syncSteps(provider, requestAccess);
      setConnection(result.connection);
      setCharge(result.charge);
    } catch {
      setSyncError(true);
    } finally {
      syncPending.current = false;
      setSyncing(false);
    }
  }, []);

  const restoreDungeon = useCallback(async () => {
    try {
      const saved = await loadDungeon(hollowStair, provider.id);
      setClock(Date.now());
      setProgress(saved.progress);
      setCharge(saved.charge);
      setMessage('');
    } catch {
      setMessage('Could not load dungeon progress.');
    }
  }, []);

  async function fight(action: Attack) {
    const useUltimate = action === 'ultimate';
    if (!progress?.hp || (useUltimate && ultimatePending.current)) return;
    if (useUltimate) ultimatePending.current = true;
    try {
      const result = await attack(hollowStair, provider.id, progress, action);
      if (action !== 'normal' && action !== 'ultimate') setClock(Date.now());
      setProgress(result.progress);
      setCharge(result.charge);
      if (result.damage > 0) {
        setMessage('');
        clearTimeout(damageTimer.current);
        setDamageShown({ id: ++feedbackId.current, damage: result.damage, critical: result.critical });
        damageTimer.current = setTimeout(() => setDamageShown(null), damageDuration);
      }
      if (result.defeated) {
        clearTimeout(rewardTimer.current);
        setRewardShown({ id: ++feedbackId.current, xp: result.defeated.xp, gold: result.defeated.gold });
        rewardTimer.current = setTimeout(() => setRewardShown(null), rewardDuration);
      }
    } catch {
      setMessage('Could not save the attack. Try again.');
    } finally {
      if (useUltimate) ultimatePending.current = false;
    }
  }

  async function upgrade(option: Upgrade) {
    if (!progress) return;
    setShopError(false);
    try {
      const updated = await purchaseUpgrade(hollowStair, provider.id, option, progress[option]);
      setProgress(updated);
    } catch {
      setShopError(true);
    }
  }

  async function startRun(fromScratch = false) {
    try {
      const nextRun = await (fromScratch ? resetDungeon : replayDungeon)(hollowStair, provider.id);
      setProgress(nextRun);
      if (fromScratch) setShopOpen(false);
      setMessage('');
      clearTimeout(damageTimer.current);
      clearTimeout(rewardTimer.current);
      setDamageShown(null);
      setRewardShown(null);
    } catch {
      setMessage('Could not start another run. Try again.');
    }
  }

  function confirmRestart() {
    Alert.alert(
      'Restart from scratch?',
      'This returns you to Floor 1 at level 1 and clears XP, gold, upgrades, and rage. You keep your step charge.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restart', style: 'destructive', onPress: () => void startRun(true) },
      ],
    );
  }

  useEffect(() => {
    const initialSync = setTimeout(() => {
      if (Platform.OS !== 'web') void restoreDungeon();
      if (AppState.currentState === 'active' || AppState.currentState == null) void synchronize();
    }, 0);
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && previous !== 'active') void synchronize();
      previous = state;
    });
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void synchronize();
    }, stepSyncInterval);
    return () => {
      clearTimeout(initialSync);
      clearInterval(interval);
      subscription.remove();
    };
  }, [restoreDungeon, synchronize]);

  const lastCooldown = Math.max(0, ...Object.values(progress?.cooldowns ?? {}));
  useEffect(() => () => {
    clearTimeout(damageTimer.current);
    clearTimeout(rewardTimer.current);
  }, []);
  const coolingDown = clock < lastCooldown;
  useEffect(() => {
    if (!coolingDown) return;
    const timer = setInterval(() => setClock(Date.now()), 200);
    return () => clearInterval(timer);
  }, [coolingDown]);

  useEffect(() => {
    if (!shopOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setShopOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [shopOpen]);

  const encounter = progress && currentEncounter(hollowStair, progress);
  const canUpgrade = !!progress && upgradeOptions.some((option) => progress.gold >= upgradeCost(progress, option));
  const ultimateReady = !!progress?.hp && charge > 0;
  const needsPermission = connection === 'permission-required';
  const stepNotice = syncError ? 'Step sync failed. Retrying automatically.'
    : connection === 'update-required' ? 'Update Health Connect to earn step charge.'
    : connection === 'unavailable' ? 'Health Connect unavailable.'
    : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <Pressable
        accessible={!!progress?.hp}
        accessibilityRole="button"
        accessibilityLabel={encounter ? `Attack ${encounter.enemy.name}` : 'Attack enemy'}
        disabled={!progress?.hp}
        onPress={() => void fight('normal')}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="box-none" style={styles.screen}>
        <View pointerEvents="none" style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{hollowStair.name}</Text>
          {encounter && (
            <Text style={styles.label}>
              Floor {encounter.floorIndex + 1} of {hollowStair.floors.length} · Encounter {encounter.encounterIndex + 1} of {encounter.floor.encounters.length}
            </Text>
          )}
          {progress && (
            <View style={styles.playerRow}>
              <View style={styles.levelBlock}>
                <Text style={styles.stat}>Level {getLevel(progress.xp)}</Text>
                <View
                  accessibilityRole="progressbar"
                  accessibilityLabel="XP toward next level"
                  accessibilityValue={{ min: 0, now: progress.xp % xpPerLevel, max: xpPerLevel }}
                  style={styles.xpTrack}
                >
                  <View style={[styles.xpFill, { width: `${100 * (progress.xp % xpPerLevel) / xpPerLevel}%` }]} />
                  <Text style={styles.xpText}>{progress.xp % xpPerLevel} / {xpPerLevel} XP</Text>
                </View>
              </View>
              <Text style={styles.goldTotal}>{progress.gold.toLocaleString()} gold</Text>
            </View>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ultimate, ${charge.toLocaleString()} charged steps`}
          accessibilityHint={progress ? `Spends all charged steps to deal ${ultimateDamage(progress, charge).toLocaleString()} damage` : undefined}
          accessibilityState={{ disabled: !ultimateReady }}
          disabled={!ultimateReady}
          onPress={() => void fight('ultimate')}
          style={({ pressed }) => [styles.ultimate, ultimateReady && styles.ultimateReady, pressed && styles.ultimatePressed]}
        >
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.ultimateText}>{compactSteps.format(charge).toLowerCase()}</Text>
        </Pressable>

        {progress && encounter ? (
          <>
            <View pointerEvents="box-none" style={[styles.arenaRow, shopOpen && styles.arenaWithShop]}>
              <View pointerEvents="none" style={styles.arena}>
                <View style={styles.damageSlot}>
                  {damageShown && (
                    <FloatingFeedback key={damageShown.id} duration={damageDuration}>
                      <Text style={[styles.damageText, damageShown.critical && styles.criticalText]}>{damageShown.damage.toLocaleString()}</Text>
                    </FloatingFeedback>
                  )}
                </View>
                {progress.hp > 0 ? (
                  <>
                    {encounter.enemy.kind !== 'ordinary' && (
                      <Text style={styles.label}>{encounter.enemy.kind === 'boss' ? 'Final boss' : 'Floor guardian'}</Text>
                    )}
                    <Text style={styles.enemy}>{encounter.enemy.name}</Text>
                    <Text style={styles.stat}>{progress.hp.toLocaleString()} / {encounter.enemy.hp.toLocaleString()} HP</Text>
                    <View style={styles.healthTrack}>
                      <View style={[styles.healthFill, { width: `${100 * progress.hp / encounter.enemy.hp}%` }]} />
                    </View>
                    <Text style={styles.label}>Tap anywhere open to attack</Text>
                  </>
                ) : <Text style={styles.enemy}>Dungeon cleared</Text>}
              </View>
              {shopOpen && (
                <ScrollView style={styles.shop} contentContainerStyle={styles.shopContent}>
                  <Text accessibilityRole="header" style={styles.stat}>Upgrades</Text>
                  <Action compact title="Restart from scratch" onPress={confirmRestart} />
                  {upgradeOptions.map((option) => {
                    const item = upgrades[option];
                    const cost = upgradeCost(progress, option);
                    const upgraded = previewUpgrade(progress, option);
                    const damageFor = option === 'weaponUpgrades' ? attackDamage : (state: Progress) => ultimateDamage(state, 1);
                    return (
                      <View key={option} style={styles.shopItem}>
                        <Text style={styles.stat}>{item.name}</Text>
                        <Text style={styles.label}>{damageFor(progress).toLocaleString()} → {damageFor(upgraded).toLocaleString()} {item.unit}</Text>
                        <Text style={styles.label}>+{item.percent}% of base damage</Text>
                        <Action compact title={`Buy · ${cost.toLocaleString()}g`} accessibilityLabel={`Buy ${item.name} upgrade for ${cost} gold`} disabled={progress.gold < cost} onPress={() => void upgrade(option)} />
                      </View>
                    );
                  })}
                  {shopError && <Text accessibilityLiveRegion="polite" style={styles.label}>Could not save the upgrade. Try again.</Text>}
                </ScrollView>
              )}
            </View>
            <View pointerEvents="box-none" style={styles.controls}>
              {!!message && <Text pointerEvents="none" accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
              <View pointerEvents="box-none" style={styles.combatActions}>
                {rewardShown && (
                  <View pointerEvents="none" accessibilityLiveRegion="polite" style={styles.rewards}>
                    <FloatingFeedback key={rewardShown.id} duration={rewardDuration}>
                      <Text style={styles.xpReward}>+{rewardShown.xp} XP</Text>
                      <Text style={styles.goldReward}>+{rewardShown.gold} gold</Text>
                    </FloatingFeedback>
                  </View>
                )}
                {progress.hp === 0 && (
                  <View style={styles.replayAction}>
                    <Action compact title="Run again" onPress={() => void startRun()} />
                  </View>
                )}
                <Action
                  compact
                  title={shopOpen ? '→' : '←'}
                  accessibilityLabel={shopOpen ? 'Close upgrades' : 'Open upgrades'}
                  muted={!shopOpen && !canUpgrade}
                  onPress={() => { setShopError(false); setShopOpen(!shopOpen); }}
                />
              </View>
              <View pointerEvents="box-none" style={[styles.row, styles.abilityRow]}>
                {abilityOptions.map((option) => {
                  const ability = abilities[option];
                  const seconds = Math.max(0, Math.ceil(((progress.cooldowns[option] ?? 0) - clock) / 1000));
                  return (
                    <Action
                      key={option}
                      square
                      title={seconds > 0 ? `${ability.name}\n${seconds}s` : ability.name}
                      accessibilityLabel={`${ability.name}, ${attackDamage(progress) * ability.multiplier} damage${seconds > 0 ? `, ${seconds} seconds remaining` : ''}`}
                      disabled={!progress.hp || progress.rage < ability.cost || seconds > 0}
                      onPress={() => void fight(option)}
                    />
                  );
                })}
              </View>
            </View>
          </>
        ) : (
          <View pointerEvents="box-none" style={styles.arena}>
            <Text pointerEvents="none" style={styles.label}>
              {Platform.OS === 'web' ? 'Open Stridefall on your phone to play.' : message || 'Loading dungeon…'}
            </Text>
            {!!message && <Action title="Reload dungeon" onPress={() => void restoreDungeon()} />}
          </View>
        )}
        {(needsPermission || stepNotice || mock) && (
          <View pointerEvents="box-none" style={styles.controls}>
            {stepNotice && <Text pointerEvents="none" accessibilityLiveRegion="polite" style={styles.label}>{stepNotice}</Text>}
            {needsPermission && <Text pointerEvents="none" style={styles.label}>Read-only step access. Step data stays on this device.</Text>}
            {(needsPermission || mock) && (
              <View pointerEvents="box-none" style={styles.row}>
                {needsPermission && (
                  <>
                    <Action title="Allow steps" disabled={syncing} onPress={() => void synchronize(true)} />
                    <Action title="Settings" disabled={syncing} onPress={openHealthConnectSettings} />
                  </>
                )}
                {mock && <Action title="+100 mock steps" disabled={syncing} onPress={() => { mock.addSteps(100); void synchronize(); }} />}
              </View>
            )}
          </View>
        )}
        {progress && (
          <View
            pointerEvents="none"
            accessibilityRole="progressbar"
            accessibilityLabel="Rage"
            accessibilityValue={{ min: 0, now: progress.rage, max: maxRage }}
            style={styles.rageTrack}
          >
            <View style={[styles.rageFill, { width: `${100 * progress.rage / maxRage}%` }]} />
            <Text style={styles.rageText}>Rage {progress.rage} / {maxRage}</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function FloatingFeedback({ children, duration }: { children: React.ReactNode; duration: number }) {
  const [phase] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(phase, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [duration, phase]);

  return (
    <Animated.View style={{
      opacity: phase.interpolate({ inputRange: [0, 0.08, 0.6, 1], outputRange: [0.5, 1, 1, 0] }),
      transform: [
        { scale: phase.interpolate({ inputRange: [0, 0.16, 1], outputRange: [1.25, 1, 1] }) },
        { translateY: phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [4, 0, -18] }) },
      ],
    }}>
      {children}
    </Animated.View>
  );
}

function Action({ title, accessibilityLabel, disabled = false, muted = false, square = false, compact = false, onPress }: {
  title: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  muted?: boolean;
  square?: boolean;
  compact?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, square && styles.squareButton, compact && styles.compactButton, disabled || muted ? styles.buttonDisabled : pressed && styles.buttonPressed]}
    >
      <Text style={[styles.buttonText, (disabled || muted) && styles.buttonTextDisabled]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f5f7fa' },
  screen: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: 14, gap: 10 },
  ultimate: { alignSelf: 'center', marginTop: 8, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: '#70568c', paddingHorizontal: 5 },
  ultimateReady: { backgroundColor: '#592b9c' },
  ultimatePressed: { backgroundColor: '#43197e' },
  ultimateText: { color: '#fff', fontWeight: '700', fontSize: 20, fontVariant: ['tabular-nums'] },
  header: { gap: 4 },
  playerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  levelBlock: { width: '50%', gap: 3 },
  xpTrack: { minHeight: 21, justifyContent: 'center', borderRadius: 5, overflow: 'hidden', backgroundColor: '#dddff3' },
  xpFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#aeb7ea' },
  xpText: { textAlign: 'center', color: '#29245b', fontSize: 12, fontWeight: '700' },
  goldTotal: { color: '#725000', fontSize: 15, fontWeight: '700' },
  title: { fontSize: 25, fontWeight: '700', color: '#182321' },
  arena: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 5 },
  arenaRow: { flex: 1, flexDirection: 'row' },
  arenaWithShop: { marginRight: -14, gap: 8 },
  enemy: { fontSize: 27, fontWeight: '700', color: '#182321', textAlign: 'center' },
  damageSlot: { minHeight: 45, justifyContent: 'center' },
  damageText: { fontSize: 18, fontWeight: '800', color: '#a7352c', textAlign: 'center' },
  criticalText: { fontSize: 36, color: '#9a3e0d' },
  healthTrack: { width: '78%', maxWidth: 300, height: 9, borderRadius: 5, backgroundColor: '#d4e2dc', overflow: 'hidden' },
  healthFill: { height: '100%', backgroundColor: '#135544' },
  rageTrack: { minHeight: 24, borderRadius: 6, backgroundColor: '#e9d9d4', overflow: 'hidden', justifyContent: 'center' },
  rageFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#e28b72' },
  rageText: { textAlign: 'center', fontWeight: '700', fontSize: 13, color: '#4b211a', fontVariant: ['tabular-nums'] },
  controls: { gap: 5 },
  row: { flexDirection: 'row', gap: 6 },
  abilityRow: { alignItems: 'flex-start' },
  combatActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 6, minHeight: 44 },
  replayAction: { marginRight: 'auto' },
  rewards: { position: 'absolute', left: '22%', right: '22%', alignItems: 'center', gap: 2, zIndex: 1 },
  xpReward: { color: '#4b3aa2', fontWeight: '700', fontSize: 14, textAlign: 'center' },
  goldReward: { color: '#725000', fontWeight: '700', fontSize: 14, textAlign: 'center' },
  label: { fontSize: 13, color: '#42544f' },
  stat: { fontSize: 14, fontWeight: '600', color: '#182321', fontVariant: ['tabular-nums'] },
  message: { minHeight: 17, fontSize: 13, color: '#135544' },
  button: { flex: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 6, borderRadius: 8, backgroundColor: '#135544' },
  squareButton: { aspectRatio: 1, minHeight: 0 },
  compactButton: { flex: 0, minHeight: 36, paddingHorizontal: 12 },
  buttonPressed: { backgroundColor: '#0a4133' },
  buttonDisabled: { backgroundColor: '#e1e9e5' },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 13, textAlign: 'center' },
  buttonTextDisabled: { color: '#42544f' },
  shop: { flexGrow: 0, width: '35%', backgroundColor: '#e5eee9', borderTopLeftRadius: 10, borderBottomLeftRadius: 10 },
  shopContent: { padding: 8, gap: 6 },
  shopItem: { gap: 4, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#b6c9bf' },
});
