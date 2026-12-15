import { Expeditions, Proficiency, timeLeft } from '../components/Expeditions';
import { buffs as expeditionEffects, buffDescription, buffValue, expeditionLevel, unspent, type Buff, type Roster } from '../dungeon/expeditions';
import { canLearn, talentPoints, talents, type Talent } from '../dungeon/talents';
import { memo, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, Animated, AppState, BackHandler, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { openHealthConnectSettings } from 'react-native-health-connect';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dpsWindowSeconds, readDps, type DamageSample } from '../dungeon/damageWindow';
import { advanceFamiliarAttacks, bladeNames, bladeBonus, weaponBonus, familiars, familiarDamageBonus, familiarLevelCap, familiarOffer, type Familiar, type FamiliarHits, type FamiliarId, type FamiliarProgress, type PurchaseQuantity } from '../dungeon/familiars';
import { formatDuration, formatFamiliarCost, formatShopCost, formatValue } from '../dungeon/format';
import type { OfflineSummary } from '../dungeon/offline';
import { stepsPerAttempt } from '../dungeon/runes';
import { RunePanel } from '../components/RunePanel';
import { EquipmentPanel, LootPrompt } from '../components/EquipmentPanel';
import { attributeIds, enchantingLevel, slotRequirement, slotUnlocked, equippedBonuses, slotNames, type CraftTarget, type GearAction, type SalvageSelection } from '../dungeon/equipment';
import { attributeBonus, rollWisp, wispBalance, wispDelay, wisps, type Wisp } from '../dungeon/wisps';
import { autoCastLevel, familiarEconomy, permanentPower, prestigeLevel, prestigeThreshold, prestigeBalance, stepsPerCharge, ultimateWallet } from '../dungeon/balance';
import { autoAttackInterval, currentDefense, combatAutoRage, criticalMultiplier, effectiveAttributes, manualRage, masteryMultiplier, specialization, abilities, abilityBuffEndsAt, abilityCost, abilityDescription, activeSet, beastmasterActive, combatInterval, combatRageCapacity, abilityOptions, abilitySlotCount, abilityReady, familiarCombatStats, attackDamage, attacksPerSecond, attributeCap, attributes, autoCastSlots, criticalChance, currentEncounter, resolveAttack, levelProgress, nextAutoCast, pendingPoints, prestigeReward, rageCapacity, upgradeCost, type Ability, type Attribute, type AutoCastMode, type Progress, type Upgrade } from '../dungeon/progression';
import { expeditionAction, learnTalent, type ExpeditionAction, startPuzzle, moveRune, transmute, acknowledgeTutorial, acknowledgeEquipment, attack, collectWisp, craftEquipment, salvageEquipment, dismissAbility, equipmentAction, loadDungeon, pauseDungeon, prestigeDungeon, purchaseUpgrade, replayDungeon, resetAttributes, resetDungeon, setFamiliarQuantity, setAbilitySlot, setAutoCast, spendAttribute, type CombatAction } from '../dungeon/save';
import { healthConnect } from '../steps/healthConnect';
import { createMockStepProvider } from '../steps/mock';
import { getRuneCharge, getLifetimeSteps } from '../steps/ledger';
import { syncSteps, type StepSnapshot } from '../steps/sync';

const mock = __DEV__ && process.env.EXPO_PUBLIC_STEP_PROVIDER === 'mock'
  ? createMockStepProvider()
  : null;
const provider = mock?.provider ?? healthConnect;
const stepSyncInterval = 60_000;
const autoCastModes = [
  ['available', 'When available', 'Ready'],
  ['fullRage', 'At full rage', 'Full'],
] as const;
const autoCastColors: Record<AutoCastMode, string> = { available: '#ae3155', fullRage: '#7542b5' };

const speedFormat = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const familiarQuantities = [1, 10, 100, 'max'] as const;
const familiarSpeedFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });

function attributeEffect(attribute: Attribute, rank: number, progress: Progress, now: number) {
  switch (attribute) {
    case 'damage': return `${100 + rank * 10}%`;
    case 'critical': return `${formatValue(criticalChance(progress, now))}%`;
    case 'haste': return `${speedFormat.format(autoAttackInterval(rank) / 1000)}s`;
    case 'familiarDamage': return `${100 + familiarDamageBonus(rank)}%`;
    case 'abilityPower': return `${formatValue(masteryMultiplier(rank))}×`;
    case 'autoRage': return `${formatValue(combatAutoRage(progress, now))}/hit`;
    case 'maxRage': return formatValue(rageCapacity(rank));
  }
}

function combatRows(progress: Progress, now: number, familiarDps: number): [string, string | number | bigint][] {
  const stats = effectiveAttributes(progress, now);
  const rate = attacksPerSecond(stats.haste);
  const rage = combatAutoRage(progress, now);
  const normalHit = (action: 'normal' | 'auto') =>
    resolveAttack({ ...progress, commanderTaps: 0 }, action, 0, now, () => 1)?.damage ?? 0n;
  return [
    ['Familiar blades', `+${formatValue(weaponBonus(progress.familiars))}%`],
    ['Normal tap damage', normalHit('normal')],
    ['Critical chance', `${formatValue(criticalChance(progress, now))}%`],
    ['Critical damage', `${formatValue(criticalMultiplier(progress))}×`],
    ['Seconds per attack', speedFormat.format(1 / rate)],
    ['Attacks per second', speedFormat.format(rate)],
    ['Auto-attack damage', normalHit('auto')],
    ['Familiar DPS', familiarDps],
    ['Rage per auto-attack', rage],
    ['Passive rage per second', rage * rate],
    ['Rage per tap', manualRage(progress)],
    ['Maximum rage', combatRageCapacity(progress, now)],
  ];
}

function formatCharges(steps: number) {
  const hundredths = Math.floor(Math.max(0, steps) / (stepsPerCharge / 100));
  return `${Math.floor(hundredths / 100)},${String(hundredths % 100).padStart(2, '0')}`;
}

function MovingWisp({ type, area, onCatch }: { type: Wisp; area: { width: number; height: number }; onCatch: () => void }) {
  const [position] = useState(() => new Animated.ValueXY());
  useEffect(() => {
    const width = Math.max(0, area.width - 80);
    const height = Math.max(0, area.height - 80);
    const top = Math.min(85, height / 3);
    let point = { x: Math.random() * width, y: top + Math.random() * (height - top) };
    position.setValue(point);
    let motion: Animated.CompositeAnimation;
    let stopped = false;
    const wander = () => {
      const target = {
        x: width * (point.x < width / 2 ? 0.55 + 0.4 * Math.random() : 0.05 + 0.4 * Math.random()),
        y: top + Math.random() * (height - top),
      };
      const duration = Math.max(800, Math.hypot(target.x - point.x, target.y - point.y) / 45 * 1000);
      motion = Animated.timing(position, { toValue: target, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false });
      motion.start(({ finished }) => {
        if (!finished || stopped) return;
        point = target;
        wander();
      });
    };
    wander();
    return () => { stopped = true; motion.stop(); };
  }, [area.width, area.height, position]);
  return <Animated.View style={[styles.wisp, { transform: position.getTranslateTransform() }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Catch ' + wisps[type].label + ' wisp'}
      onPressIn={onCatch} style={styles.wispTarget}><View pointerEvents="none" style={[styles.wispOrb, { backgroundColor: wisps[type].color }]}><Text style={styles.wispGlyph}>{'\u2726'}</Text></View></Pressable>
  </Animated.View>;
}

function AbilityTitle({ progress, id, unlocked }: { progress: Progress; id: Ability; unlocked?: boolean }) {
  const ability = abilities[id];
  const cost = abilityCost(progress, id);
  return <View style={styles.abilityTitleRow}>
    <Text style={[styles.stat, styles.abilityTitle]}>{ability.icon} {ability.name}{unlocked && ' unlocked'}</Text>
    <Text style={[styles.label, id !== 'execute' && cost !== ability.cost && styles.modifiedAbilityValue]}>
      {id === 'execute' ? 'All rage' : `${cost} rage`}
    </Text>
  </View>;
}

function AbilityDetails({ progress, id }: { progress: Progress; id: Ability }) {
  return <Text style={styles.label}>{abilityDescription(progress, id).map((part, index) =>
    typeof part === 'string' ? part : <Text key={index} style={part.modified ? styles.modifiedAbilityValue : undefined}>
      {Number(part.value.toFixed(2)).toString().replace('.', ',')}
    </Text>)}</Text>;
}

const combatImpactDuration = 180;
const tapImpactDuration = 260;
const tapImpactSize = 36;

function flashImpact(phase: Animated.Value, duration = combatImpactDuration) {
  phase.setValue(0);
  Animated.timing(phase, {
    toValue: 1, duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
  }).start();
}
const damageDuration = 500;
const rewardDuration = 3000;
export default function DungeonScreen() {
  const [connection, setConnection] = useState<StepSnapshot['connection'] | null>(null);
  const [stepBalance, setStepBalance] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [tripsOpen,setTripsOpen]=useState(false);
  const [tripError,setTripError]=useState('');
  const [runeOpen, openRunes] = useState(false);
  const [runeChargeUnits, setRuneChargeUnits] = useState(0);
  const [siphon] = useState(() => new Animated.Value(0));
  const lastSiphon = useRef(0);
  const [equipmentOpen, openEquipment] = useState(false);
  const [gearError, setGearError] = useState('');
  const [lootQueue, setLootQueue] = useState<string[]>([]);
  const [scrapReward, showScraps] = useState('');
  const [wisp, showWisp] = useState<{ type: Wisp; expires: number } | null>(null);
  const wispClaimed = useRef(false);
  const scrapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [offline, setOffline] = useState<{ combat: OfflineSummary | null; elapsed: number; awaySteps?: number; chargesGained?: number } | null>(null);
  const [abilityTip, setAbilityTip] = useState<number | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [lifetimeSteps, setLifetimeSteps] = useState<number>();
  const [battleArea, setBattleArea] = useState({ width: 0, height: 0, y: 0 });
  const openStats = () => {
    setStatsOpen(true);
    void getLifetimeSteps(provider.id).then(setLifetimeSteps).catch(() => setLifetimeSteps(undefined));
  };
  const [restoring, setRestoring] = useState(true);
  const [message, setMessage] = useState('');
  const [dps, setDps] = useState<number | bigint>(0);
  const damageSamples = useRef<DamageSample[]>([]);
  const [damageShown, setDamageShown] = useState<{ id: number; damage: bigint; critical: boolean } | null>(null);
  const [rewardShown, setRewardShown] = useState<{ id: number; xp: number; kind: 'ordinary' | 'guardian' | 'boss' } | null>(null);
  const feedbackId = useRef(0);
  const nextFamiliarFeedback = useRef(0);
  const criticalVisibleUntil = useRef(0);
  const damageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const rewardTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const majorRewardUntil = useRef(0);
  const [abilitiesOpen, setAbilitiesOpen] = useState(false);
  const [selectedAbilitySlot, selectAbilitySlot] = useState<number | null>(null);
  const [abilitiesError, setAbilitiesError] = useState(false);
  const autoCastPending = useRef(false);
  const familiarAttackPending = useRef(false);
  const [familiarImpacts] = useState(() => familiars.map(() => new Animated.Value(0)));
  const nextFamiliarImpact = useRef<FamiliarHits>({});
  const [autoImpact] = useState(() => new Animated.Value(0));
  const [tapImpacts] = useState(() => Array.from({ length: 6 }, () => ({
    position: new Animated.ValueXY(),
    phase: new Animated.Value(0),
  })));
  const nextTapImpact = useRef(0);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopError, setShopError] = useState(false);
  const [weaponDetailsOpen, setWeaponDetailsOpen] = useState(false);
  const [clock, setClock] = useState(Date.now);
  const [foreground, setForeground] = useState(AppState.currentState === 'active' || AppState.currentState == null);
  const [attributesOpen, setAttributesOpen] = useState(false);
  const [attributeError, setAttributeError] = useState(false);
  const syncPending = useRef<Promise<StepSnapshot> | null>(null);
  const [prestigeOpen, setPrestigeOpen] = useState(false);
  const [prestigeError, setPrestigeError] = useState('');
  const [prestiging, setPrestiging] = useState(false);
  const prestigePending = useRef(false);

  const canTravel=(progress?.gear.prestigeLevel??0)>=expeditionLevel;
  const rhythm1=progress?.rhythmSince?.[0], rhythm2=progress?.rhythmSince?.[1];
  const activeEffects=(Object.keys(expeditionEffects) as Buff[]).filter(id=>(progress?.expeditionBuffs?.[id]??0)>clock);
  const completed=progress?.expeditions?.jobs.filter(j=>j.end<=clock).length??0;
  const trainingPoints=Object.values(progress?.expeditions?.roster??{}).reduce((sum,t)=>sum+unspent(t),0);
  async function tripAction(action:ExpeditionAction) {
    try {
      const result=await expeditionAction(provider.id,action);
      setProgress(result.progress);
      setRuneChargeUnits(result.units);
      setClock(Date.now());
      setTripError('');
    } catch (error) {
      setTripError('Could not save the expedition. Try again.');
      throw error;
    }
  }
  const refreshTrips=useEffectEvent(()=>void tripAction({type:'refresh'}).catch(()=>{}));
  useEffect(()=>{
    if(!foreground||!canTravel) return;
    const tick=setInterval(()=>setClock(Date.now()),tripsOpen||activeEffects.length?1000:15000);
    const initial=tripsOpen?setTimeout(refreshTrips,0):undefined;
    const refresh=tripsOpen?setInterval(refreshTrips,15000):undefined;
    return ()=>{clearTimeout(initial);clearInterval(tick);clearInterval(refresh);};
  },[foreground,canTravel,tripsOpen,activeEffects.length]);
  const shardsUnlocked = (progress?.gear.prestigeLevel ?? 0) >= enchantingLevel;
  const shards = Math.floor(runeChargeUnits / stepsPerAttempt);
  useEffect(() => {
    if (!foreground || !shardsUnlocked) return;
    let active = true;
    async function refresh() {
      try {
        const units = await getRuneCharge(provider.id,[rhythm1,rhythm2].filter((time):time is number=>time!==undefined));
        if (active) setRuneChargeUnits(units);
      } catch {
        if (active) setGearError('Could not refresh Stride Shards.');
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), runeOpen ? 7500 : 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [runeOpen, foreground, shardsUnlocked,rhythm1,rhythm2]);

  const synchronize = useCallback(async (requestAccess = false, away?: { from: number; to: number }) => {
    if (Platform.OS !== 'android' && !mock) return;
    if (syncPending.current) {
      if (!away) return;
      await syncPending.current.catch(() => undefined);
    }
    const request = syncSteps(provider, requestAccess, away);
    syncPending.current = request;
    setSyncing(true);
    setSyncError(false);
    try {
      const result = await request;
      setConnection(result.connection);
      if (result.runeChargeUnits !== undefined) setRuneChargeUnits(result.runeChargeUnits);
      setStepBalance(result.charge);
      return result;
    } catch {
      setSyncError(true);
    } finally {
      if (syncPending.current === request) {
        syncPending.current = null;
        setSyncing(false);
      }
    }
  }, []);

  const restoreDungeon = useCallback(async () => {
    setRestoring(true);
    try {
      const saved = await loadDungeon(provider.id);
      setClock(Date.now());
      setProgress(saved.progress);
      setStepBalance(saved.charge);
      setRuneChargeUnits(saved.runeChargeUnits);
      setMessage('');
      const summary = saved.summary ? { combat: saved.summary, elapsed: saved.summary.elapsed } : null;
      if (summary) setOffline(summary);
      void synchronize(false, saved.away).then(synced => {
        const away = saved.away;
        if (synced?.awaySteps === undefined || !away) return;
        const awaySteps = synced.awaySteps;
        const chargesGained = Math.floor(synced.charge / stepsPerCharge) - Math.floor(Math.max(0, synced.charge - awaySteps) / stepsPerCharge);
        if (summary) setOffline(current => current === summary ? { ...summary, awaySteps, chargesGained } : current);
        else if (awaySteps) setOffline(current => current ?? { combat: null, elapsed: away.to - away.from, awaySteps, chargesGained });
      });
    } catch {
      setMessage('Could not load dungeon progress.');
    } finally {
      setRestoring(false);
    }
  }, [synchronize]);

  const updateDps = useCallback((now: number) => {
    const { recent, dps } = readDps(damageSamples.current, now);
    damageSamples.current = recent;
    setDps(dps);
  }, []);

  async function fight(action: CombatAction) {
    if (!progress?.hp || prestigeOpen || restoring) return;
    const automatic = action === 'autoCast';
    if (automatic && (autoCastPending.current || !nextAutoCast(progress, Date.now()))) return;
    if (automatic) autoCastPending.current = true;
    try {
      const result = await attack(provider.id, progress, action, () => AppState.currentState == null || AppState.currentState === 'active');
      if (typeof action === 'string' && (automatic || action in abilities)) setClock(Date.now());
      setProgress(result.progress);
      setStepBalance(result.charge);
      if (result.damage > 0) {
        setMessage('');
        const time = Date.now();
        if (time - lastSiphon.current >= 350) {
          lastSiphon.current = time;
          siphon.setValue(0);
          Animated.timing(siphon, { toValue: 1, duration: 320, useNativeDriver: true }).start();
        }
        damageSamples.current.push({ time, damage: result.damageDealt });
        if (typeof action === 'object') {
          for (const { id, index } of familiars) {
            if (!action.familiarHits[id] || time < (nextFamiliarImpact.current[id] ?? 0)) continue;
            nextFamiliarImpact.current[id] = time + combatImpactDuration;
            flashImpact(familiarImpacts[index]);
          }
        } else if (action === 'auto') {
          flashImpact(autoImpact);
        }
        const showNormal = time >= criticalVisibleUntil.current && (typeof action === 'string' || time >= nextFamiliarFeedback.current);
        if (result.critical || showNormal) {
          if (result.critical) criticalVisibleUntil.current = time + damageDuration;
          if (typeof action === 'object') nextFamiliarFeedback.current = time + damageDuration;
          clearTimeout(damageTimer.current);
          setDamageShown({ id: ++feedbackId.current, damage: result.damage, critical: result.critical });
          damageTimer.current = setTimeout(() => setDamageShown(null), damageDuration);
        }
      }
      const lootId = result.loot?.id;
      if (lootId) setLootQueue(queue => queue.includes(lootId) ? queue : [...queue, lootId]);
      if (result.loot?.scraps) {
        showScraps('+' + result.loot.scraps + ' scraps');
        clearTimeout(scrapTimer.current);
        scrapTimer.current = setTimeout(() => showScraps(''), 1500);
      }
      if (result.defeated && (result.defeated.kind !== 'ordinary' || Date.now() >= majorRewardUntil.current)) {
        if (result.defeated.kind !== 'ordinary') majorRewardUntil.current = Date.now() + rewardDuration;
        clearTimeout(rewardTimer.current);
        setRewardShown({ id: ++feedbackId.current, xp: result.defeated.xp, kind: result.defeated.kind });
        rewardTimer.current = setTimeout(() => setRewardShown(null), rewardDuration);
      }
    } catch {
      setMessage('Could not save the attack. Try again.');
    } finally {
      if (automatic) autoCastPending.current = false;
    }
  }

  async function handleGear(action: GearAction, id: string) {
    setGearError('');
    try {
      setProgress(await equipmentAction(provider.id, action, id));
    } catch {
      setGearError('Could not save the equipment change.');
    }
  }

  async function handleSalvage(selection: SalvageSelection) {
    setGearError('');
    try {
      const next = await salvageEquipment(provider.id, selection);
      setProgress(next);
      setLootQueue(queue => queue.filter(id => next.gear.owned[id]));
    } catch {
      setGearError('Could not salvage the selected gear. Try again.');
    }
  }

  function closeEquipment() {
    openEquipment(false);
    const fresh = Object.keys(progress?.gear.owned ?? {}).filter(id => progress?.gear.owned[id].isNew);
    if (fresh.length) {
      void acknowledgeEquipment(provider.id, fresh).then(setProgress).catch(() => setGearError('Could not save which items were seen.'));
    }
  }

  async function handleCraft(target: CraftTarget) {
    setGearError('');
    try {
      const result = await craftEquipment(provider.id, target);
      setProgress(result.progress);
      return result.id;
    } catch {
      setGearError('Could not craft equipment.');
    }
  }

  async function handleWisp() {
    if (!progress || !wisp || wispClaimed.current) return;
    wispClaimed.current = true;
    showWisp(null);
    try {
      const result = await collectWisp(provider.id, progress.runNumber, wisp.type, wisp.expires,
        () => AppState.currentState == null || AppState.currentState === 'active');
      setProgress(result.progress);
      if (result.earned || result.scraps || result.xp || result.aether) {
        showScraps('+' + formatValue(result.earned || result.scraps || result.xp || result.aether) + ' ' + (result.scraps ? 'scraps' : wisps[wisp.type].label));
        clearTimeout(scrapTimer.current);
        scrapTimer.current = setTimeout(() => showScraps(''), 2000);
      }
      setClock(Date.now());
    } catch {
      setMessage('Could not catch the wisp.');
    }
  }

  async function upgrade(kind: Upgrade) {
    if (!progress) return;
    setShopError(false);
    try {
      const updated = await purchaseUpgrade(provider.id, progress, kind);
      setProgress(updated);
    } catch {
      setShopError(true);
    }
  }

  function clearCombatFeedback(resetDps: boolean) {
    if (resetDps) {
      damageSamples.current = [];
      setDps(0);
    }
    majorRewardUntil.current = 0;
    setMessage('');
    clearTimeout(damageTimer.current);
    clearTimeout(rewardTimer.current);
    setDamageShown(null);
    setRewardShown(null);
  }

  async function startRun(fromScratch = false) {
    try {
      const nextRun = await (fromScratch ? resetDungeon : replayDungeon)(provider.id);
      setProgress(nextRun);
      if (fromScratch) setShopOpen(false);
      clearCombatFeedback(fromScratch);
    } catch {
      setMessage('Could not start another run. Try again.');
    }
  }

  async function confirmPrestige() {
    if (!progress || prestigePending.current) return;
    prestigePending.current = true;
    setPrestiging(true);
    setPrestigeError('');
    try {
      const result = await prestigeDungeon(provider.id, progress, stepBalance);
      setProgress(result.progress);
      setStepBalance(result.charge);
      if (result.ascended) {
        setPrestigeOpen(false);
        showWisp(null);
        setShopOpen(false);
        clearCombatFeedback(true);
      } else {
        setPrestigeError('Progress or step balance changed. Review the updated amounts.');
      }
    } catch {
      setPrestigeError('Could not complete Rebirth. Try again.');
    } finally {
      prestigePending.current = false;
      setPrestiging(false);
    }
  }

  function confirmRestart() {
    Alert.alert(
      'Restart from scratch?',
      'This returns you to Forest Path at level 1 and clears campaign progress, equipment, scraps, Aether, and Echoes. This also clears Rune Dust, saved boards, Stride Shards, expeditions, Proficiency and talents. You keep your ultimate charges.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restart', style: 'destructive', onPress: () => void startRun(true) },
      ],
    );
  }

  useEffect(() => {
    const initialSync = setTimeout(() => {
      if (Platform.OS !== 'web') void restoreDungeon();
      else if (AppState.currentState === 'active' || AppState.currentState == null) void synchronize();
    }, 0);
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
      if (state !== 'active') showWisp(null);
      if (state === 'active' && previous !== 'active') {
        if (Platform.OS !== 'web') void restoreDungeon();
        else void synchronize();
      } else if (previous === 'active' && state !== 'active' && Platform.OS !== 'web') {
        void pauseDungeon(provider.id).catch(() => setMessage('Could not save the offline start.'));
      }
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

  useEffect(() => {
    if (!foreground) return;
    const timer = setInterval(() => {
      if (damageSamples.current.length) updateDps(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [foreground, updateDps]);

  const lastCooldown = Math.max(...Object.values(progress?.wisps ?? {}), wisp?.expires ?? 0,progress?.focusUntil ?? 0, progress?.keenEdgeUntil ?? 0, progress?.sunder?.until ?? 0, ...Object.values(progress?.cooldowns ?? {}));
  useEffect(() => () => {
    clearTimeout(damageTimer.current);
    clearTimeout(rewardTimer.current);
    clearTimeout(scrapTimer.current);
  }, []);
  const coolingDown = clock < lastCooldown || (progress ? (activeSet(progress) === 'beastmaster' && !beastmasterActive(progress, clock)) : false);
  useEffect(() => {
    if (!coolingDown) return;
    const timer = setInterval(() => setClock(Date.now()), 200);
    return () => clearInterval(timer);
  }, [coolingDown]);

  useEffect(() => {
    if (!shopOpen && !abilitiesOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setShopOpen(false);
      setAbilitiesOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [shopOpen, abilitiesOpen]);

  const encounter = progress && currentEncounter(progress);
  const level = levelProgress(progress?.xp ?? 0);
  const rageCap = progress ? combatRageCapacity(progress, clock) : rageCapacity(0);
  const shownRage = Math.min(progress?.rage ?? 0, rageCap);
  const points = progress ? pendingPoints(progress) : 0;
  const interval = progress ? combatInterval(progress, clock) : 2000;
  const enlightenment=progress?buffValue(progress,'enlightenment',clock):0;
  const bonusRank = progress ? attributeBonus(progress.wisps, clock) : 0;
  const battling = foreground && !!progress?.hp && !prestigeOpen && !restoring;
  const hasFamiliars = !!progress && Object.keys(progress.familiars).length > 0;
  const bleedTick = Math.min(...(progress?.bleeds.map(bleed => bleed.nextTick) ?? []));
  const sunder = progress?.sunder;
  const sunderSeconds = Math.max(0, Math.ceil(((sunder?.until ?? 0) - clock) / 1000));
  const rageTick = progress?.rageSurge?.nextTick ?? Infinity;
  const enabledSlots = Object.keys(progress?.autoCastBySlot ?? {}).length;
  const unlockedSlots = autoCastSlots(level.level);
  const selectedAutoCastMode = selectedAbilitySlot === null ? undefined : progress?.autoCastBySlot[selectedAbilitySlot];
  const autoCasting = battling && unlockedSlots > 0 && enabledSlots > 0;
  const availableAbilities = abilityOptions.filter(ability => level.level >= abilities[ability].level);
  const run = progress?.runNumber;
  const timedAttack = useEffectEvent(fight);
  useEffect(() => {
    if (!battling || wisp) return;
    const timer = setTimeout(() => {
      wispClaimed.current = false;
      const now = Date.now();
      setClock(now);
      showWisp({ type: rollWisp(), expires: now + wispBalance.catchMs });
    }, wispDelay()*(1-0.05*(progress?.talents?.beacon??0)));
    return () => clearTimeout(timer);
  }, [battling, wisp, run,progress?.talents?.beacon]);

  useEffect(() => {
    if (!wisp) return;
    const timer = setTimeout(() => showWisp(null), battling ? Math.max(0, wisp.expires - Date.now()) : 0);
    return () => clearTimeout(timer);
  }, [battling, wisp, run,progress?.talents?.beacon]);

  useEffect(() => {
    if (!battling) return;
    // Anchor each swing to its deadline so delayed frames do not discard attacks.
    let deadline = performance.now() + interval;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const swing = async () => {
      deadline += interval;
      await timedAttack('auto');
      if (!cancelled) timer = setTimeout(swing, Math.max(0, deadline - performance.now()));
    };
    timer = setTimeout(swing, interval);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [battling, interval, run]);

  useEffect(() => {
    if (!autoCasting) return;
    const timer = setInterval(() => void timedAttack('autoCast'), 200);
    return () => clearInterval(timer);
  }, [autoCasting, run]);

  const tickFamiliars = useEffectEvent(async (remainder: FamiliarHits, elapsedMs: number) => {
    if (!progress || !battling) return;
    const familiarHits = advanceFamiliarAttacks(progress.familiars, remainder, elapsedMs);
    if (Object.keys(familiarHits).length === 0) return;
    familiarAttackPending.current = true;
    try {
      await fight({ familiarHits });
    } finally {
      familiarAttackPending.current = false;
    }
  });

  useEffect(() => {
    if (!battling || !hasFamiliars) return;
    const remainder: FamiliarHits = {};
    let previous = Math.floor(performance.now());
    const timer = setInterval(() => {
      if (familiarAttackPending.current) return;
      const now = Math.floor(performance.now());
      void tickFamiliars(remainder, now - previous);
      previous = now;
    }, 100);
    return () => clearInterval(timer);
  }, [battling, hasFamiliars, run]);

  function confirmRespec(current: Progress) {
    const spent = Object.values(current.attributes).reduce((sum, rank) => sum + rank, 0);
    Alert.alert('Reset attributes?', `Spend ${wispBalance.respecCost} Aether to return ${spent} allocated points for this run?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', onPress: async () => {
        setAttributeError(false);
        try {
          setProgress(await resetAttributes(provider.id, current));
        } catch {
          setAttributeError(true);
        }
      } },
    ]);
  }

  async function allocate(attribute: Attribute) {
    if (!progress) return;
    setAttributeError(false);
    try {
      setProgress(await spendAttribute(provider.id, attribute, progress));
    } catch {
      setAttributeError(true);
    }
  }

  async function equipAbility(ability: Ability | null) {
    if (!progress || selectedAbilitySlot === null) return;
    setAbilitiesError(false);
    try {
      setProgress(await setAbilitySlot(provider.id, progress, selectedAbilitySlot, ability));
    } catch {
      setAbilitiesError(true);
    }
  }

  async function toggleAutoCast(slot: number, mode: AutoCastMode | null) {
    finishTutorial('autoCast');
    if (!progress) return;
    setAbilitiesError(false);
    try {
      setProgress(await setAutoCast(provider.id, progress, slot, mode));
    } catch {
      setAbilitiesError(true);
    }
  }

  async function hideTip(ability: Ability) {
    if (!progress) return;
    try {
      setProgress(await dismissAbility(provider.id, ability, progress));
    } catch {
      setMessage('Could not dismiss the ability tip. Try again.');
    }
  }

  const weaponCost = progress ? upgradeCost(progress) : 0n;
  const canUpgrade = !!progress && (progress.essence >= weaponCost || familiars.some(familiar => {
    const state = progress.familiars[familiar.id];
    const offer = familiarOffer(familiar, state?.level ?? 0, 1, progress.essence,progress.expeditions?.roster[familiar.id]?.rank);
    return (offer.count > 0 && offer.cost <= progress.essence) || familiar.enhancements.some(({ level, cost }) =>
      !!state && state.level >= level && !state.enhancements.includes(level) && cost <= progress.essence);
  }));
  const gearStats = progress ? equippedBonuses(progress.gear).stats : null;
  const offlineCombat = offline?.combat;
  const familiarDps = progress && (statsOpen || shopOpen) ? familiarCombatStats(progress, clock) : null;
  const { charges, partialSteps } = ultimateWallet(stepBalance);
  const ultimateReady = battling && charges > 0;
  function finishTutorial(id: string) {
    if (progress && !progress.tutorials.includes(id)) {
      void acknowledgeTutorial(provider.id, id).then(setProgress).catch(() => setMessage('Could not save tutorial.'));
    }
  }
  function visitEquipment() {
    if (progress?.gear.firstGuardian) finishTutorial('equipment');
    openEquipment(true);
  }
  const tutorial = progress?.gear.firstGuardian && !progress.tutorials.includes('equipment')
    ? { id: 'equipment', text: 'Open Equipment to equip your first armor.' }
    : progress && level.level >= 10 && !progress.tutorials.includes('autoCast')
      ? { id: 'autoCast', text: 'Open Abilities to set up Auto-Cast for a hotbar slot.' } : null;
  const bonus = progress ? prestigeReward(progress) : 0;
  const buffs = progress ? [
    ...(bonusRank ? [`+${bonusRank} all stats · ${formatDuration((progress.wisps.attributes ?? 0) - clock)}`] : []),
    ...((progress.wisps.fury ?? 0) > clock ? [`×${wispBalance.furyMultiplier} taps & ultimates · ${Math.ceil((progress.wisps.fury! - clock) / 1000)}s`] : []),
    ...(['focus', 'keenEdge', 'rageSurge'] as const).filter(id => abilityBuffEndsAt(progress, id) > clock).map(id => abilities[id].name),
    beastmasterActive(progress, clock) ? 'Beastmaster' : '',
    progress.critStreak ? 'Crit ×' + criticalMultiplier(progress, progress.critStreak) : '',
  ].filter(Boolean).join(' / ') : '';
  const pendingLoot = lootQueue.find(id => progress?.gear.owned[id]);
  useEffect(() => {
    if (!pendingLoot || offline || equipmentOpen || shopOpen) return;
    const timer = setTimeout(() => setLootQueue(queue => queue.filter(id => id !== pendingLoot)), 6000);
    return () => clearTimeout(timer);
  }, [pendingLoot, offline, equipmentOpen, shopOpen]);
  const needsPermission = connection === 'permission-required';
  const stepNotice = syncError ? 'Step sync failed. Retrying automatically.'
    : connection === 'update-required' ? 'Update Health Connect to earn step charge.'
    : connection === 'unavailable' ? 'Health Connect unavailable.'
    : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <Modal transparent visible={offline !== null} animationType="fade" onRequestClose={() => setOffline(null)}>
        {offline && (
          <View style={styles.offlineBackdrop}>
            <View style={styles.offlineCard} accessibilityViewIsModal>
              <Text accessibilityRole="header" style={styles.title}>Enemies defeated while away: {offlineCombat?.enemies ?? 0}</Text>
              {offlineCombat?.completed && <Text style={styles.stat}>{offlineCombat.completed}</Text>}
              <View style={styles.offlineRewards}>
                <Text style={[styles.xpReward, styles.majorReward]}>+{formatValue(offlineCombat?.xp ?? 0)} XP</Text>
                <Text style={[styles.essenceTotal, styles.majorReward]}>+{formatValue(offlineCombat?.essence ?? 0n)} Essence</Text>
                {offline.awaySteps !== undefined && <Text style={[styles.chargeReward, styles.majorReward]}>+{offline.chargesGained} ultimate {offline.chargesGained === 1 ? 'charge' : 'charges'}</Text>}
              </View>
              <Text style={styles.label}>
                {formatDuration(offline.elapsed)} away{progress && !offlineCombat?.completed ? ' · Dungeon ' + (progress.dungeonIndex + 1) + ', Floor ' + progress.floorId : ''}{offlineCombat?.completed ? ` / ${formatDuration(offlineCombat.fighting)} fighting` : ''}
              </Text>
              {offlineCombat && <Text style={styles.label}>{[
                `${offlineCombat.floors} floors completed`,
                offlineCombat.levels ? `+${offlineCombat.levels} levels` : '',
                offlineCombat.scraps ? `+${offlineCombat.scraps} scraps` : '',
                offlineCombat.equipment ? `${offlineCombat.equipment} gear found` : '',
                offlineCombat.duplicates ? `${offlineCombat.duplicates} duplicates converted to crafting scraps` : '',
                progress?.prestigeUnlocked && offlineCombat.prestige ? `+${offlineCombat.prestige} pending Echoes` : '',
              ].filter(Boolean).join(' / ')}</Text>}

              <Action title={offlineCombat?.completed ? 'Enter next dungeon' : 'Close'} onPress={() => {
                setOffline(null);
                if (offlineCombat?.completed) void startRun();
              }} />
            </View>
          </View>
        )}
      </Modal>
      {progress && statsOpen && <Modal transparent visible animationType="fade" onRequestClose={() => setStatsOpen(false)}>
        <View style={styles.offlineBackdrop}>
          <View style={[styles.offlineCard, styles.statsCard]} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={styles.title}>Stats</Text>
            <ScrollView>
              {[
                ...combatRows(progress, clock, familiarDps?.total ?? 0),
                ['Recent combat DPS', dps],
                ['Run Essence earned', progress.runEssence], ['Enemy defense factor', currentDefense(progress)], ['Total damage dealt', progress.lifetime.damage], ['Total manual taps', progress.lifetime.taps],
                ['Enemies defeated', progress.lifetime.kills], ['Highest dungeon', progress.gear.highestDungeon],
                ['Aether', progress.aether], ['Current Echoes', progress.prestigeBonus], ['Potential Echoes', prestigeReward(progress)],
                ['Rebirths', progress.lifetime.prestiges], ['Steps credited', lifetimeSteps],
              ].map(([label, value]) => value !== undefined && <View key={label} style={styles.statsDetailRow}>
                <Text style={styles.label}>{label}</Text>
                <Text style={styles.stat}>{typeof value === 'string' ? value : formatValue(value)}</Text>
              </View>)}
            </ScrollView>
            <Action compact title="Close" onPress={() => setStatsOpen(false)} />
          </View>
        </View>
      </Modal>}
      {progress && canTravel && tripsOpen && <Expeditions p={progress} now={clock} act={tripAction} error={tripError} close={()=>setTripsOpen(false)}/>}
      {progress && runeOpen && <RunePanel act={handleGear} error={gearError} gear={progress.gear} units={runeChargeUnits} close={() => openRunes(false)}
        start={async () => { const next = await startPuzzle(provider.id, progress.gear.sequence); setProgress(next); if (next.gear.sequence > progress.gear.sequence) setRuneChargeUnits(value => Math.max(0, value - stepsPerAttempt)); await synchronize(); }}
        move={async (a,b) => { const puzzle = progress.gear.puzzle; if (puzzle) setProgress(await moveRune(provider.id, puzzle.id, puzzle.moves, a,b)); }}
        exchange={async (from,to) => setProgress(await transmute(provider.id, from,to))} />}
      {progress && equipmentOpen && !runeOpen && <EquipmentPanel shards={shards} onSalvage={handleSalvage} tutorials={progress.tutorials} finishTutorial={finishTutorial} onRunes={() => openRunes(true)} gear={progress.gear} message={gearError} act={handleGear} onCraft={handleCraft} close={closeEquipment} />}
      <EffectTicks active={battling} nextTick={bleedTick} run={run} onTick={() => fight('bleed')} />
      <EffectTicks active={battling} nextTick={rageTick} run={run} onTick={() => fight('rageTick')} />
      <Pressable
        accessible={!!progress?.hp}
        accessibilityRole="button"
        accessibilityLabel={encounter ? `Attack ${encounter.enemy.name}` : 'Attack enemy'}
        disabled={!battling && !shopOpen}
        onPress={({ nativeEvent }) => {
          if (shopOpen) { setShopOpen(false); return; }
          const { locationX, locationY } = nativeEvent;
          if (Number.isFinite(locationX) && Number.isFinite(locationY)) {
            const tap = tapImpacts[nextTapImpact.current];
            nextTapImpact.current = (nextTapImpact.current + 1) % tapImpacts.length;
            tap.position.setValue({ x: locationX - tapImpactSize / 2, y: locationY - tapImpactSize / 2 });
            flashImpact(tap.phase, tapImpactDuration);
          }
          void fight('normal');
        }}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="box-none" style={styles.screen}>
        <View pointerEvents="box-none" style={styles.header}>
          {progress && (
            <View pointerEvents="box-none" style={styles.playerRow}>
              <View style={styles.equipmentHeader}>
                {shardsUnlocked && <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.stat, styles.shards]}
                  accessibilityLabel={`Stride Shards ${shards}`}>◈ {formatValue(shards)}</Text>}
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.stat, styles.aether]}
                  accessibilityLabel={`Aether ${formatValue(progress.aether)}`}>◆ {formatValue(progress.aether)}</Text>
                <Text style={styles.stat} accessibilityLabel={`Scraps ${formatValue(progress.gear.scraps)}`}>{'\u2699\uFE0E'} {formatValue(progress.gear.scraps)}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Level ${level.level}, ${points} attribute points available`}
                accessibilityHint="Open attributes"
                onPress={() => { setAttributeError(false); setAttributesOpen(true); }}
                style={styles.levelBlock}
              >
                <View style={styles.levelHeading}>
                  <Text style={styles.stat}>Level {level.level}</Text>
                  {points > 0 && <Text accessibilityLiveRegion="polite" style={styles.levelTip}>LEVEL UP</Text>}
                </View>
                <View
                  accessibilityRole="progressbar"
                  accessibilityLabel="XP toward next level"
                  accessibilityValue={{ min: 0, now: level.xp, max: level.required }}
                  style={styles.xpTrack}
                >
                  <View style={[styles.xpFill, { width: `${100 * (level.xp) / level.required}%` }]} />
                  <Text style={styles.xpText}>{formatValue(level.xp)} / {formatValue(level.required)} XP</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Open stats" onPress={openStats} style={styles.combatStats}>
                <Text style={styles.stat} accessibilityLabel={`Tap damage ${formatValue(attackDamage(progress, clock))}`}>{'\u{1F5E1}\uFE0E'} {formatValue(attackDamage(progress, clock))}</Text>
                <Text style={styles.stat} accessibilityLabel={`DPS ${formatValue(dps)}`} accessibilityHint={`Average damage over ${dpsWindowSeconds} seconds`}>{'\u2694\uFE0E'} {formatValue(dps)}</Text>
                <Animated.Text numberOfLines={1} style={[styles.essenceTotal,{transform:[{scale:siphon.interpolate({inputRange:[0,.7,.85,1],outputRange:[1,1,1.08,1]})}]}]} accessibilityLabel={`Essence ${formatValue(progress.essence)}`}>✦ {formatValue(progress.essence)}</Animated.Text>
              </Pressable>
            </View>
          )}
          {tutorial && !offline && !equipmentOpen && !shopOpen && !abilitiesOpen && <Pressable accessibilityRole="button" accessibilityLabel={tutorial.text + ' Dismiss tip.'} onPress={() => finishTutorial(tutorial.id)} style={styles.tutorial}>
            <Text style={styles.stat}>{tutorial.text}  ×</Text>
          </Pressable>}
          {activeEffects.length>0&&progress&&<ScrollView horizontal style={{flexGrow:0}} contentContainerStyle={{gap:6}}>
            {activeEffects.map(id=><Pressable key={id} accessibilityRole="button" onPress={()=>Alert.alert(expeditionEffects[id][0],buffDescription(id)+' · '+timeLeft(progress.expeditionBuffs![id]!-Date.now())+' left')}>
              <Text style={styles.tutorial}>{expeditionEffects[id][0]} · {timeLeft(progress.expeditionBuffs![id]!-clock)}</Text>
            </Pressable>)}
          </ScrollView>}
          <Text pointerEvents="none" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.dungeonLine}>
            {encounter ? `Dungeon ${(progress?.dungeonIndex ?? 0) + 1} / Floor ${encounter.floorIndex + 1} / Encounter ${encounter.encounterIndex + 1}` : 'Dungeon 1'}
          </Text>
        </View>
        {progress && encounter ? (
          <>
            <View pointerEvents="box-none" style={styles.battleBody}
              onLayout={({ nativeEvent: { layout: { width, height, y } } }) => setBattleArea({ width, height, y })}>
              <View pointerEvents="box-none" style={styles.equipmentAction}>
                <MenuAction kind="equipment" label="Open equipment" expanded={equipmentOpen} onPress={visitEquipment} />
                {pendingLoot && !equipmentOpen && !offline && <LootPrompt id={pendingLoot} open={() => { setLootQueue(queue => queue.filter(id => id !== pendingLoot)); visitEquipment(); }} />}
                {!!scrapReward && <Text pointerEvents="none" style={styles.label}>{scrapReward}</Text>}
              </View>
              {wisp && battling && !equipmentOpen && !offline && !shopOpen && <MovingWisp type={wisp.type} area={battleArea} onCatch={() => void handleWisp()} />}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Charge, ${charges.toLocaleString()} available, ${partialSteps} of ${stepsPerCharge} steps toward the next charge`}
                accessibilityHint={`Spends one charge to deal ${formatValue(resolveAttack(progress, 'ultimate', stepsPerCharge, clock)?.damage ?? 0n)} damage`}
                accessibilityState={{ disabled: !ultimateReady }}
                disabled={!ultimateReady || shopOpen}
                pointerEvents={shopOpen ? 'none' : 'auto'}
                onPress={() => void fight('ultimate')}
                style={({ pressed }) => [styles.ultimate, ultimateReady && styles.ultimateReady, pressed && styles.ultimatePressed]}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ultimateText}>{formatCharges(stepBalance)}</Text>
              </Pressable>
              <View pointerEvents="box-none" style={styles.arenaRow}>
                <View pointerEvents="none" style={styles.arena}>
                  <View style={styles.damageSlot}>
                    {damageShown && (
                      <FloatingFeedback key={damageShown.id} duration={damageDuration}>
                        <Text style={[styles.damageText, damageShown.critical && styles.criticalText]} numberOfLines={1} adjustsFontSizeToFit>{damageShown.critical && '✦ CRIT '}{formatValue(damageShown.damage)}</Text>
                      </FloatingFeedback>
                    )}
                  </View>
                  {progress.hp > 0 ? (
                    <>
                      {encounter.enemy.kind !== 'ordinary' && (
                        <Text style={styles.label}>{encounter.enemy.kind === 'boss' ? 'Final boss' : 'Floor guardian'}</Text>
                      )}
                      <Text style={styles.enemy}>{encounter.enemy.name}</Text>
                      <Text style={styles.stat}>{formatValue(progress.hp)} / {formatValue(encounter.enemy.hp)} HP</Text>
                      <View style={styles.healthRow}>
                        <View style={styles.healthTrack}>
                          <View style={[styles.healthFill, { width: `${Number(progress.hp * 10000n / encounter.enemy.hp) / 100}%` }]} />
                        </View>
                        {(progress.bleeds.length > 0 || sunderSeconds > 0) && (
                          <View style={styles.enemyEffects}>
                            {progress.bleeds.length > 0 && (
                              <Text accessibilityLabel={`Bleeding, ${progress.bleeds.length} stacks`} style={styles.bloodDrop}>
                                {'\u{1FA78}'}{progress.bleeds.length > 1 ? ` ${progress.bleeds.length}` : ''}
                              </Text>
                            )}
                            {sunder && sunderSeconds > 0 && (
                              <Text accessibilityLabel={`${abilities.sunder.name}, ${sunder.stacks} stacks, ${sunderSeconds} seconds left`} style={styles.sunderEffect}>
                                {abilities.sunder.icon} {sunder.stacks} {sunderSeconds}s
                              </Text>
                            )}
                          </View>
                        )}
                      </View>
                      <Fighters siphon={siphon} progress={progress.familiars} impacts={familiarImpacts} autoImpact={autoImpact} />
                      {!!buffs && <Text style={styles.buffText}>{buffs}</Text>}
                      {!progress.hasTappedToAttack && <Text style={styles.label}>Tap anywhere open to attack</Text>}
                    </>
                  ) : <Text style={styles.enemy}>{encounter.enemy.kind === 'guardian' ? 'Floor cleared' : 'Dungeon cleared'}</Text>}
                </View>
              </View>
            </View>
            <View pointerEvents="box-none" style={styles.controls}>
              {!!message && <Text pointerEvents="none" accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
              <View pointerEvents="box-none" style={styles.combatActions}>
                <View style={styles.abilitiesAction}>
                  <MenuAction kind="abilities" label="Open abilities" expanded={abilitiesOpen} onPress={() => { setAbilitiesError(false); selectAbilitySlot(0); if (level.level >= 10) finishTutorial('autoCast'); setAbilitiesOpen(true); }} />
                </View>
                {canTravel && <Action compact title={'Expeditions'+(completed?' · ✓'+completed:'')+(trainingPoints?' · +'+trainingPoints:'')} accessibilityLabel="Open familiar expeditions" onPress={()=>setTripsOpen(true)}/>}
                {rewardShown && (
                  <View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.rewards,canTravel&&{bottom:46}]}>
                    <FloatingFeedback key={rewardShown.id} duration={rewardDuration}>
                      <Text style={[styles.xpReward, rewardShown.kind !== 'ordinary' && styles.majorReward]}>+{formatValue(rewardShown.xp)} XP</Text>
                    </FloatingFeedback>
                  </View>
                )}
                {!progress.hp && (
                  <View style={styles.replayAction}>
                    <Action compact title={progress.offlineFloorCleared
                      ? encounter.enemy.kind === 'guardian' ? 'Continue to next floor'
                        : 'Continue to next dungeon'
                      : 'Replay campaign'} onPress={() => void startRun()} />
                  </View>
                )}
                <MenuAction
                  kind="upgrades"
                  label={shopOpen ? 'Close upgrades' : 'Open upgrades'}
                  expanded={shopOpen}
                  muted={!shopOpen && !canUpgrade}
                  onPress={() => { setShopError(false); setWeaponDetailsOpen(false); setShopOpen(!shopOpen); }}
                />
              </View>
              {availableAbilities.filter(option => !progress.seenAbilities.includes(option)).map(option => (
                <Pressable key={option} accessibilityRole="button" accessibilityHint="Dismiss ability tip" style={styles.tip} onPress={() => void hideTip(option)}>
                  <AbilityTitle progress={progress} id={option} unlocked />
                  <AbilityDetails progress={progress} id={option} />
                </Pressable>
              ))}
              {progress.abilitySlots.some(Boolean) && (
                <View pointerEvents="box-none" style={styles.row}>
                  {progress.abilitySlots.map((option, slot) => {
                    if (!option || level.level < abilities[option].level) return <View key={slot} pointerEvents="none" style={styles.emptyAbilitySlot} />;
                    const ability = abilities[option];
                    const buffEnd = abilityBuffEndsAt(progress, option);
                    const buffActive = buffEnd > clock;
                    const endsAt = buffActive ? buffEnd : ability.cooldown ? progress.cooldowns[option] ?? 0 : 0;
                    const seconds = Math.max(0, Math.ceil((endsAt - clock) / 1000));
                    const ready = abilityReady(progress, option, clock);
                    const showTip = !progress.seenAbilities.includes(option);
                    const autoCastMode = unlockedSlots ? progress.autoCastBySlot[slot] : undefined;
                    const cost = option === 'execute' ? 'All rage' : `${abilityCost(progress, option)} rage`;
                    const status = seconds > 0 ? `${seconds}s${buffActive ? ' active' : ''}` : cost;
                    return (
                      <View key={slot} style={[styles.hotbarSlot, abilityTip === slot && styles.hotbarSlotRaised]}>
                        {abilityTip === slot && <View pointerEvents="none" style={[styles.hotbarTip, slot < 2 ? styles.hotbarTipLeft : slot > 2 ? styles.hotbarTipRight : styles.hotbarTipCenter]}>
                          <AbilityTitle progress={progress} id={option} />
                          <AbilityDetails progress={progress} id={option} />
                        </View>}
                        <Action title={ability.name} subtitle={status}
                        accessibilityLabel={`${ability.name}, ${seconds > 0 ? `${seconds} seconds ${buffActive ? 'of buff' : 'until ready'}` : cost}${autoCastMode ? `, Auto-Cast ${autoCastMode === 'fullRage' ? 'at full rage' : 'when available'}` : ''}`}
                        autoCastMode={autoCastMode}
                        highlighted={(option === 'cleave' && progress.cleaveReady) || buffActive}
                        onLongPress={() => setAbilityTip(slot)}
                        onPressOut={() => setAbilityTip(null)}
                        muted={!ready}
                        onPress={() => { if (ready) void fight(option); else if (showTip) void hideTip(option); }}
                        />
                      </View>
                    );
                  })}
                </View>
              )}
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
            accessibilityValue={{ min: 0, now: shownRage, max: rageCap }}
            style={styles.rageTrack}
          >
            <View style={[styles.rageFill, { width: `${100 * shownRage / rageCap}%` }]} />
            <Text style={styles.rageText}>Rage {formatValue(shownRage)} / {formatValue(rageCap)}</Text>
          </View>
        )}
        {progress && abilitiesOpen && (
          <View style={styles.shopOverlay}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close abilities" style={StyleSheet.absoluteFill} onPress={() => setAbilitiesOpen(false)} />
            <View style={[styles.abilitiesPopup, { top: battleArea.y, height: battleArea.height + 10 }]}>
              <View style={styles.abilitiesHeader}>
                <Text accessibilityRole="header" style={styles.abilitiesTitle}>Abilities</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close abilities panel" onPress={() => setAbilitiesOpen(false)} style={styles.panelClose}>
                  <Text style={styles.stat}>Close</Text>
                </Pressable>
              </View>
              <View style={styles.row}>
                {progress.abilitySlots.map((ability, slot) => {
                  const mode = !!unlockedSlots && progress.autoCastBySlot[slot];
                  return (
                    <Pressable key={slot} accessibilityRole="button"
                      accessibilityLabel={`Slot ${slot + 1}, ${ability ? abilities[ability].name : 'empty'}${mode ? ', Auto-Cast on' : ''}`}
                      accessibilityState={{ selected: selectedAbilitySlot === slot }}
                      onPress={() => { selectAbilitySlot(slot); if (level.level >= 10) finishTutorial('autoCast'); }}
                      style={[styles.slotButton, selectedAbilitySlot === slot && styles.slotButtonSelected, mode && { borderWidth: 2, borderColor: autoCastColors[mode] }]}>
                      <Text style={[styles.stat, selectedAbilitySlot === slot && styles.buttonText]}>{slot + 1}</Text>
                      {ability && <Text style={styles.label}>{abilities[ability].icon}</Text>}
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.label}>Auto-Cast · {enabledSlots}/{unlockedSlots} assigned{unlockedSlots < abilitySlotCount && ` · Next slot at level ${(unlockedSlots + 1) * autoCastLevel}`}</Text>
              <View style={styles.abilitySettings}>
                {selectedAbilitySlot !== null && progress.abilitySlots[selectedAbilitySlot] && unlockedSlots > 0 && (
                  <View style={styles.autoCastHeader}>
                    {autoCastModes.map(([option, label, shortLabel]) => {
                      const selected = selectedAutoCastMode === option;
                      const disabled = !selectedAutoCastMode && enabledSlots >= unlockedSlots;
                      return (
                        <Pressable key={option} accessibilityRole="switch"
                          accessibilityLabel={`Auto-Cast slot ${selectedAbilitySlot + 1}: ${label}`}
                          accessibilityState={{ checked: selected, disabled }}
                          disabled={disabled} hitSlop={{ top: 6, bottom: 6 }} onPress={() => void toggleAutoCast(selectedAbilitySlot, selected ? null : option)}
                          style={[styles.autoCastToggle, selected && { backgroundColor: autoCastColors[option] }, disabled && styles.buttonDisabled]}>
                          <Text style={[styles.abilityHeaderButtonText, selected && styles.abilityHeaderButtonTextSelected]}>{shortLabel}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                {selectedAbilitySlot !== null && progress.abilitySlots[selectedAbilitySlot] && (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Clear slot ${selectedAbilitySlot + 1}`} style={styles.autoCastToggle} onPress={() => void equipAbility(null)}>
                    <Text style={styles.abilityHeaderButtonText}>Clear</Text>
                  </Pressable>
                )}
              </View>
              {abilitiesError && <Text accessibilityLiveRegion="polite" style={styles.message}>Could not save abilities. Try again.</Text>}
              <ScrollView style={styles.abilityList} contentContainerStyle={styles.abilityListContent}>
                {availableAbilities.length === 0 && <Text style={styles.label}>Reach level {abilities.crush.level} to unlock Crush.</Text>}
                {availableAbilities.map(id => {
                  const ability = abilities[id];
                  const slot = progress.abilitySlots.indexOf(id);
                  return (
                    <View key={id} style={styles.abilityCard}>
                      <Pressable disabled={selectedAbilitySlot === null} accessibilityRole="button"
                        accessibilityLabel={`Equip ${ability.name}`} onPress={() => void equipAbility(id)}
                        style={selectedAbilitySlot !== null && styles.equipTarget}>
                        <AbilityTitle progress={progress} id={id} />
                        {slot !== -1 && <Text style={styles.label}>Slot {slot + 1}</Text>}
                        <AbilityDetails progress={progress} id={id} />
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        )}
        {progress && shopOpen && (
          <View style={styles.shopOverlay}>
            <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close upgrades" onPress={() => setShopOpen(false)} />
            <View style={[styles.shop, { top: battleArea.y, height: battleArea.height + 10 }]}>
              <View style={styles.quantityBar} accessibilityLabel="Familiar purchase quantity">
                {familiarQuantities.map(option => (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected: option === (progress.familiarQuantity ?? 1) }}
                    onPress={() => void setFamiliarQuantity(provider.id, option).then(setProgress).catch(() => setShopError(true))}
                    hitSlop={{ top: 7, bottom: 7 }}
                    style={[styles.quantity, option === (progress.familiarQuantity ?? 1) && styles.quantitySelected]}
                  >
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.quantityText}>{option === 'max' ? 'Max' : `${option}×`}</Text>
                  </Pressable>
                ))}
              </View>
              <ScrollView contentContainerStyle={styles.shopContent}>
                <View style={styles.weaponShopItem}>
                  <View style={styles.familiarShopRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Weapon, level ${progress.weaponUpgrades}, ${attackDamage(progress)} tap damage`}
                      accessibilityState={{ expanded: weaponDetailsOpen }}
                      onPress={() => setWeaponDetailsOpen(!weaponDetailsOpen)}
                      style={styles.familiarDetailsButton}
                    >
                      <Text style={styles.stat}>{'\u2694'} Infusion {weaponDetailsOpen ? '\u25b4' : '\u25be'}</Text>
                      <Text style={styles.label}>Lv. {progress.weaponUpgrades}</Text>
                      <Text style={styles.label}>{formatValue(attackDamage(progress))} dmg</Text>
                    </Pressable>
                    <View style={styles.familiarBuy}>
                      <Action dense title={`${formatShopCost(weaponCost)} ✦`}
                        accessibilityLabel={`Infuse weapon for ${formatShopCost(weaponCost)} essence`}
                        disabled={progress.essence < weaponCost} onPress={() => void upgrade('weapon')} />
                    </View>
                  </View>
                  {weaponDetailsOpen && (
                    <View style={styles.familiarDetails}>
                      <Text style={styles.label}>Familiar blades · +{formatValue(weaponBonus(progress.familiars))}% weapon damage</Text>
                      <Text style={styles.label}>Buy a familiar’s level {familiarEconomy.bladeLevel} enhancement to add {formatValue(familiarEconomy.bladePercentPerLevel)}% per level to taps, auto-attacks and weapon-based abilities. Blades stack additively.</Text>
                      <Text style={styles.label}>{formatValue(attackDamage({ ...progress, weaponUpgrades: progress.weaponUpgrades + 1 }))} dmg after upgrade</Text>
                    </View>
                  )}
                </View>
                <FamiliarShop roster={canTravel?progress.expeditions?.roster:undefined} progress={progress.familiars} quantity={progress.familiarQuantity ?? 1} combat={familiarDps!} essence={progress.essence} onPurchase={upgrade} />
                <View style={styles.shopItem}>
                  <Action compact title={'Rebirth'+(talentPoints(progress)>0?' · '+talentPoints(progress)+' talent points':'')} onPress={() => { setPrestigeError(''); setPrestigeOpen(true); }} />
                  <Action compact title="Restart from scratch" onPress={confirmRestart} />
                </View>
                {shopError && <Text accessibilityLiveRegion="polite" style={styles.label}>Could not save the upgrade. Try again.</Text>}
              </ScrollView>
            </View>
          </View>
        )}
      </View>
      {progress && attributesOpen && (
        <Modal transparent visible animationType="fade" onRequestClose={() => setAttributesOpen(false)}>
          <View style={styles.modalBackdrop}>
            <ScrollView style={styles.levelPopup} contentContainerStyle={styles.levelPopupContent} bounces={false}>
              <Text accessibilityRole="header" style={styles.enemy}>Attributes</Text>
              <Text style={styles.label}>{points} {points === 1 ? 'point' : 'points'} available</Text>
              {bonusRank > 0 && <Text style={styles.wispBonus}>+{bonusRank} all attributes · {formatDuration((progress.wisps.attributes ?? 0) - clock)} left</Text>}
              {attributeIds.map(attribute => {
                const rank = progress.attributes[attribute];
                const gearRank = gearStats?.[attribute] ?? 0;
                const total = rank + gearRank + bonusRank + enlightenment;
                const preview = { ...progress, attributes: { ...progress.attributes, [attribute]: rank + 1 } };
                return (
                  <View key={attribute} style={styles.attributeItem}>
                    <View style={styles.attributeRow}>
                      <View style={styles.attributeName}>
                        <Text style={styles.stat}>{attributes[attribute].name} · {rank}/{attributeCap}
                          {gearRank > 0 && <Text style={styles.gearBonus}> +{gearRank} gear</Text>}
                          {enlightenment>0&&<Text style={styles.wispBonus}> +{enlightenment} expedition</Text>}
                          {bonusRank > 0 && <Text style={styles.wispBonus}> +{bonusRank} wisp</Text>}
                        </Text>
                        <Text style={styles.attributeBonus}>{attributes[attribute].bonus}</Text>
                        <Text style={styles.label}>
                          {attributeEffect(attribute, total, progress, clock)}
                          {rank < attributeCap ? ` → ${attributeEffect(attribute, total + 1, preview, clock)}` : ' · Max'}
                          {attribute === 'haste' && ' per attack'}
                        </Text>
                      </View>
                      <View style={styles.attributeSpend}>
                        <Action compact title="+" accessibilityLabel={`Spend one point on ${attributes[attribute].name}`} disabled={!points || rank >= attributeCap} onPress={() => void allocate(attribute)} />
                      </View>
                    </View>
                  {specialization[attribute].map((description, i) => {
                    const threshold = (i + 1) * 25;
                    if (rank+enlightenment < threshold) return null;
                    return <Text key={description} style={styles.label}>{rank<threshold?'Temporary · ':''}{threshold}/{threshold} · {description}</Text>;
                  })}
                  </View>
                );
              })}
              <View style={styles.respec}>
                <Action compact title={`Respec · ${wispBalance.respecCost} Aether`}
                  disabled={progress.aether < wispBalance.respecCost || !Object.values(progress.attributes).some(Boolean)}
                  onPress={() => confirmRespec(progress)} />
              </View>
              {attributeError && <Text accessibilityLiveRegion="polite" style={styles.label}>Could not save the attribute. Try again.</Text>}
              <Action compact title="Close" onPress={() => setAttributesOpen(false)} />
            </ScrollView>
          </View>
        </Modal>
      )}
      {progress && prestigeOpen && (
        <Modal transparent visible animationType="fade" onRequestClose={() => { if (!prestigePending.current) setPrestigeOpen(false); }}>
          <View style={styles.modalBackdrop}>
            <ScrollView style={styles.levelPopup} contentContainerStyle={styles.levelPopupContent} bounces={false}>
              <Text accessibilityRole="header" style={styles.enemy}>Rebirth</Text>
              <Text style={styles.stat}>Legacy Level {prestigeLevel(progress.prestigeBonus)}</Text>
              <Text style={styles.label}>{progress.prestigeBonus} Echoes · {formatValue(permanentPower(progress.prestigeBonus))}× damage</Text>
              {progress.prestigeUnlocked && <Text style={styles.label}>{progress.pendingPrestige} pending Echoes · projected Legacy Level {prestigeLevel(progress.prestigeBonus + progress.pendingPrestige)}</Text>}
              <Text style={styles.label}>{progress.prestigeBonus} / {prestigeThreshold(prestigeLevel(progress.prestigeBonus) + 1)} Echoes toward next level</Text>
              {!slotUnlocked(progress.gear,'ring') && <Text style={styles.label}>Legacy {slotRequirement('ring')} · {slotNames.ring}</Text>}
              {prestigeLevel(progress.prestigeBonus) < enchantingLevel && <Text style={styles.label}>Legacy {enchantingLevel} · Enchanting, disenchanting and Stride Shards</Text>}
              {!slotUnlocked(progress.gear,'ring2') && <Text style={styles.label}>Legacy {slotRequirement('ring2')} · {slotNames.ring2}</Text>}
              {!canTravel && <Text style={styles.label}>Legacy {expeditionLevel} · Familiar Expeditions</Text>}
              {progress.gear.prestigeLevel>0&&<>
                <Text style={styles.stat}>Permanent talents · {talentPoints(progress)} points</Text>
                <Text style={styles.label}>One point per Legacy level. Rebirth keeps your choices.</Text>
                {(Object.keys(talents) as Talent[]).map(id=>{
                  const [name,max,detail]=talents[id],rank=progress.talents?.[id]??0;
                  return <View key={id} style={[styles.attributeRow,(id==='overflow'||id==='rhythm')&&{marginLeft:18}]}>
                    <View style={styles.attributeName}><Text style={styles.stat}>{name} · {rank}/{max}</Text><Text style={styles.label}>{detail}</Text></View>
                    <Action compact title="+" disabled={!canLearn(progress,id)} onPress={()=>Alert.alert('Learn '+name+'?',detail+' This choice is permanent.',[
                      {text:'Cancel',style:'cancel'},{text:'Spend point',onPress:()=>void learnTalent(provider.id,id,rank).then(setProgress).catch(()=>setPrestigeError('Could not save talent.'))}
                    ])}/>
                  </View>;
                })}
              </>}
              {!progress.prestigeUnlocked && <Text style={styles.label}>Clear {prestigeBalance.requiredDungeons} dungeon{prestigeBalance.requiredDungeons === 1 ? '' : 's'} to unlock Rebirth.</Text>}
              {progress.prestigeUnlocked && !bonus && <Text style={styles.label}>Siphon Essence to earn Echoes.</Text>}
              <Text style={styles.label}>Highest dungeon reached: {progress.gear.highestDungeon}</Text>
              <Text style={styles.label}>Keeps equipment, enchantments, Dust, crafting scraps, rarity unlocks, Echoes, Aether, and Stride Shards. Proficiency and expeditions carry over.</Text>
              <Text style={styles.label}>Resets dungeon progress, Essence, levels, allocated points, infusions, familiars, ability access, autocast assignments, active buffs and rage.</Text>
              <Text style={styles.stat}>Lose {charges.toLocaleString()} unused ultimate {charges === 1 ? 'charge' : 'charges'} and {partialSteps.toLocaleString()} steps of partial progress.</Text>
              {prestigeError !== '' && <Text accessibilityLiveRegion="polite" style={styles.message}>{prestigeError}</Text>}
              <Action compact title={prestiging ? 'Rebirthing…' : 'Confirm Rebirth'} disabled={!bonus || prestiging} onPress={() => void confirmPrestige()} />
              <Action compact title="Cancel" disabled={prestiging} onPress={() => setPrestigeOpen(false)} />
            </ScrollView>
          </View>
        </Modal>
      )}
      <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {tapImpacts.map(({ position, phase }, index) => (
          <Animated.View key={index} style={[styles.tapImpactOrigin, { transform: position.getTranslateTransform() }]}>
            <ImpactFlash phase={phase} style={styles.tapImpact} />
          </Animated.View>
        ))}
      </View>
    </SafeAreaView>
  );
}

function EffectTicks({ active, nextTick, run, onTick }: { active: boolean; nextTick: number; run?: number; onTick: () => Promise<void> }) {
  const tick = useEffectEvent(onTick);
  useEffect(() => {
    if (!active || !Number.isFinite(nextTick)) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const dispatch = async () => {
      await tick();
      if (!cancelled) timer = setTimeout(dispatch, 1000);
    };
    const delay = nextTick - Date.now();
    timer = setTimeout(dispatch, delay >= 0 ? delay : 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, nextTick, run]);
  return null;
}

function FamiliarShop({ roster, progress, quantity, combat, essence, onPurchase }: {
  roster?:Roster;
  progress: FamiliarProgress;
  quantity: PurchaseQuantity;
  combat: ReturnType<typeof familiarCombatStats>;
  essence: bigint;
  onPurchase: (offer: Upgrade) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState<FamiliarId | null>(null);
  const totalDps = combat.total;
  return (
    <>
      <Text accessibilityRole="header" style={styles.stat}>Familiars · {formatValue(totalDps)} total DPS</Text>
      {familiars.map(familiar => {
        const { id, glyph, name, enhancements } = familiar;
        const state = progress[id];
        const stats = combat.rows[familiar.index];
        const { level } = stats;
        const offer = familiarOffer(familiar, level, quantity, essence,roster?.[id]?.rank);
        const available = enhancements.filter(item => item.level <= level && !state?.enhancements.includes(item.level));
        const hasEnhancement = available.length > 0;
        const isExpanded = expanded === id;
        const purchaseLabel = level === 0 ? 'Unlock' : 'Level up';
        return (
          <View key={id} style={styles.shopItem}>
            <View style={styles.familiarShopRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${level > 0 ? `level ${level}, ${formatValue(stats.dps)} DPS` : 'locked'}${hasEnhancement ? ', enhancement available' : ''}`}
                accessibilityState={{ expanded: isExpanded }}
                onPress={() => setExpanded(isExpanded ? null : id)}
                style={styles.familiarDetailsButton}
              >
                <Text style={styles.stat}>{glyph} {name} {isExpanded ? '▴' : '▾'}</Text>
                <Text style={styles.label}>
                  {level ? `Lv. ${level}` : 'Locked'}
                  {hasEnhancement && <Text style={styles.enhancementReady}> {'\u2726'}</Text>}
                </Text>
                {level > 0 && <Text style={styles.label}>{formatValue(stats.dps)} DPS ({totalDps ? (100 * stats.dps / totalDps).toFixed(1) : 0}%)</Text>}
              </Pressable>
              {level < familiarLevelCap && (
                <View style={styles.familiarBuy}>
                  <Action dense
                    title={`${offer.count || 1}×\n${formatFamiliarCost(offer.count ? offer.cost : offer.nextCost)} ✦`}
                    accessibilityLabel={offer.count ? `${purchaseLabel} ${name}, ${offer.count} levels for ${formatFamiliarCost(offer.cost)} essence` : `No affordable levels for ${name}`}
                    disabled={!offer.count || offer.cost > essence}
                    onPress={() => void onPurchase({ familiar: id, quantity })}
                  />
                </View>
              )}
            </View>
            {isExpanded && (
              <View style={styles.familiarDetails}>
                {roster && <Proficiency roster={roster} id={id}/>}
                <Text style={styles.label}>{familiarSpeedFormat.format(level ? stats.speed : 1 / familiar.interval)} attacks/s</Text>
                <Text style={styles.label}>{formatValue(stats.damage)} damage/hit</Text>
                <Text style={styles.label}>{bladeNames[id]} · {bladeBonus(state)
                  ? `+${formatValue(bladeBonus(state))}% weapon damage`
                  : `Buy the level ${familiarEconomy.bladeLevel} enhancement for +${formatValue(familiarEconomy.bladePercentPerLevel)}% weapon damage per ${name} level.`}</Text>
                {available.map(item => (
                  <View key={item.level} style={styles.familiarShopRow}>
                    <Text style={[styles.label, styles.enhancementName]}>{item.name}{'\n'}{item.multiplier}× damage{item.level === familiarEconomy.bladeLevel && ` + ${bladeNames[id]}`}</Text>
                    <Action compact title={`${formatFamiliarCost(item.cost)} ✦`}
                      accessibilityLabel={`Buy ${item.name}, level ${item.level}, ${item.multiplier} times damage for ${formatFamiliarCost(item.cost)} essence`}
                      disabled={essence < item.cost}
                      onPress={() => void onPurchase({ familiar: id, enhancement: item.level })}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </>
  );
}

function Fighters({ progress, impacts, autoImpact, siphon }: { siphon: Animated.Value; progress: FamiliarProgress; impacts: readonly Animated.Value[]; autoImpact: Animated.Value }) {
  function flank(roster: Familiar[]) {
    return (
      <View style={styles.familiarFlank}>
        {roster.map(familiar => (
          <View key={familiar.id} style={styles.familiarSlot}>
            {progress[familiar.id] && <FamiliarSprite familiar={familiar} impact={impacts[familiar.index]} />}
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.fighters}>
      {flank(familiars.slice(0, 4))}
      <View style={styles.playerSprite}>
        <Animated.Text accessible={false} style={{ position: 'absolute', color: '#49cabe', opacity: siphon.interpolate({inputRange:[0,.1,.9,1], outputRange:[0,1,.8,0]}), transform:[{translateY:siphon.interpolate({inputRange:[0,1],outputRange:[-90,5]})}] }}>✦ ˙</Animated.Text>
        <Text accessibilityLabel="Player character" style={styles.playerGlyph}>{'\u{1F93A}'}</Text>
        <ImpactFlash phase={autoImpact} style={styles.autoImpact} />
      </View>
      {flank(familiars.slice(4))}
    </View>
  );
}

const FamiliarSprite = memo(function FamiliarSprite({ familiar, impact }: { familiar: Familiar; impact: Animated.Value }) {
  return (
    <View accessible accessibilityLabel={familiar.name} style={styles.familiarSprite}>
      <Text style={styles.familiarGlyph}>{familiar.glyph}</Text>
      <ImpactFlash phase={impact} style={[styles.familiarImpact, familiar.index < 4 ? { right: -3 } : { left: -3 }]} />
    </View>
  );
});

const ImpactFlash = memo(function ImpactFlash({ phase, style }: { phase: Animated.Value; style: StyleProp<TextStyle> }) {
  const opacity = phase.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 0] });
  const scale = phase.interpolate({ inputRange: [0, 0.24, 1], outputRange: [0.6, 1.15, 0.75] });
  return (
    <Animated.Text accessible={false} style={[styles.impactGlyph, style, { opacity, transform: [{ scale }] }]}>
      {'\u2726'}
    </Animated.Text>
  );
});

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

const menuIcons = { abilities: '\u2726', upgrades: '\u2692\uFE0E' };

function MenuAction({ kind, label, expanded, muted = false, onPress }: {
  kind: keyof typeof menuIcons | 'equipment';
  label: string;
  expanded: boolean;
  muted?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => [styles.menuButton, styles[kind], (pressed || muted) && styles.menuButtonMuted]}
    >
      {kind === 'equipment' ? (
        <View pointerEvents="none" style={styles.shield}>
          <View style={styles.shieldTip} />
        </View>
      ) : <Text style={styles.menuIcon}>{menuIcons[kind]}</Text>}
    </Pressable>
  );
}

function Action({ title, subtitle, accessibilityLabel, disabled = false, muted = false, highlighted = false, autoCastMode, compact = false, dense = false, onPress, onLongPress, onPressOut }: {
  title: string;
  subtitle?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  muted?: boolean;
  highlighted?: boolean;
  autoCastMode?: AutoCastMode;
  compact?: boolean;
  dense?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  onPressOut?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressOut={onPressOut}
      hitSlop={dense ? { top: 6, bottom: 6 } : undefined}
      style={({ pressed }) => [
        styles.button, subtitle && styles.abilityButton, compact && styles.compactButton, dense && styles.denseButton,
        disabled || muted ? styles.buttonDisabled : pressed && styles.buttonPressed,
        highlighted && styles.buttonHighlighted,
        autoCastMode && { borderWidth: 2, borderColor: autoCastColors[autoCastMode] },
        autoCastMode && highlighted && styles.buttonAutomatedHighlighted,
      ]}
    >
      <Text numberOfLines={subtitle || dense ? 2 : undefined} adjustsFontSizeToFit={dense || !!subtitle} minimumFontScale={0.7}
        style={[styles.buttonText, subtitle && styles.abilityName, dense && styles.denseButtonText, (disabled || muted) && styles.buttonTextDisabled]}>{title}</Text>
      {!!subtitle && <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.abilityStatus, (disabled || muted) && styles.buttonTextDisabled]}>{subtitle}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f5f7fa' },
  screen: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: 14, gap: 10 },
  ultimate: { alignSelf: 'center', width: 68, height: 68, borderRadius: 34, marginTop: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#70568c', paddingHorizontal: 14, paddingVertical: 5 },
  ultimateReady: { backgroundColor: '#592b9c' },
  ultimatePressed: { backgroundColor: '#43197e' },
  ultimateText: { color: '#fff', fontWeight: '700', fontSize: 20, fontVariant: ['tabular-nums'] },

  header: { gap: 4 },
  playerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  levelBlock: { width: '33%', gap: 3, minHeight: 44, justifyContent: 'center' },
  levelHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 5 },
  levelTip: { backgroundColor: '#dddff3', color: '#29245b', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, fontSize: 11, fontWeight: '700' },
  xpTrack: { minHeight: 21, justifyContent: 'center', borderRadius: 5, overflow: 'hidden', backgroundColor: '#dddff3' },
  xpFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#aeb7ea' },
  xpText: { textAlign: 'center', color: '#29245b', fontSize: 12, fontWeight: '700' },
  respec: { alignSelf: 'center' },
  shards: { color: '#096781' },
  aether: { color: wisps.aether.color },
  equipmentAction: { position: 'absolute', left: 0, top: 0, right: '50%', marginRight: 38, gap: 4, zIndex: 2, alignItems: 'flex-start' },
  equipmentHeader: { flex: 1, alignItems: 'flex-start', gap: 2 },
  tutorial: { paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#d8eee4', borderRadius: 6 },
  dungeonLine: { textAlign: 'center', color: '#46534c', fontSize: 15, fontWeight: '600' },
  chargeReward: { color: '#563082', fontWeight: '700' },
  statsDetailRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  abilityButton: { flex: 0, minHeight: 60, paddingHorizontal: 2, paddingVertical: 3 },
  abilityName: { fontSize: 13, lineHeight: 15, textAlign: 'center' },
  abilityStatus: { fontSize: 11, color: '#fff', textAlign: 'center' },
  abilityTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  abilityTitle: { flex: 1 },
  hotbarSlot: { flex: 1, minWidth: 0 },
  hotbarSlotRaised: { zIndex: 9 },
  hotbarTip: { position: 'absolute', bottom: '100%', marginBottom: 5, width: 205, padding: 9, borderRadius: 8, backgroundColor: '#f6f8ef', borderWidth: 1, borderColor: '#8d9c8c' },
  hotbarTipLeft: { left: 0 },
  hotbarTipCenter: { alignSelf: 'center' },
  hotbarTipRight: { right: 0 },
  combatStats: { flex: 1, alignItems: 'flex-end', gap: 2 },
  wisp: { opacity: 0.72, position: 'absolute', zIndex: 5, top: 0, left: 0, width: 80, height: 80, alignItems: 'center', justifyContent: 'center' },
  wispTarget: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  wispOrb: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  wispGlyph: { color: '#fff', fontSize: 25 },
  offlineBackdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#10191299' },
  offlineCard: { padding: 20, borderRadius: 14, gap: 10, backgroundColor: '#f3f6ef' },
  statsCard: { maxHeight: '95%' },
  offlineRewards: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  essenceTotal: { color: '#176c70', fontVariant: ['tabular-nums'], fontSize: 15, fontWeight: '700' },
  title: { fontSize: 25, fontWeight: '700', color: '#182321' },
  arena: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 5 },
  battleBody: { flex: 1, gap: 10 },
  buffText: { color: '#345748', textAlign: 'center', fontSize: 13 },
  arenaRow: { flex: 1, flexDirection: 'row' },
  enemy: { fontSize: 27, fontWeight: '700', color: '#182321', textAlign: 'center' },
  damageSlot: { minHeight: 45, justifyContent: 'center' },
  damageText: { fontSize: 18, fontWeight: '800', color: '#a7352c', textAlign: 'center' },
  criticalText: { fontSize: 30, fontWeight: '900', color: '#a63b05', textShadowColor: '#ffd883', textShadowRadius: 5 },
  enemyEffects: { gap: 2 },
  sunderEffect: { fontSize: 11, color: '#80551c', fontWeight: '700', fontVariant: ['tabular-nums'] },
  healthRow: { width: '85%', maxWidth: 320, flexDirection: 'row', alignItems: 'center', gap: 5 },
  bloodDrop: { fontSize: 13 },
  healthTrack: { flex: 1, height: 9, borderRadius: 5, backgroundColor: '#d4e2dc', overflow: 'hidden' },
  healthFill: { height: '100%', backgroundColor: '#135544' },
  rageTrack: { minHeight: 24, borderRadius: 6, backgroundColor: '#e9d9d4', overflow: 'hidden', justifyContent: 'center' },
  rageFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#e28b72' },
  rageText: { textAlign: 'center', fontWeight: '700', fontSize: 13, color: '#4b211a', fontVariant: ['tabular-nums'] },
  controls: { gap: 5 },
  row: { flexDirection: 'row', gap: 6 },
  tip: { backgroundColor: '#e5eee9', borderRadius: 8, padding: 8 },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#13292388', padding: 16 },
  levelPopup: { flexGrow: 0, width: '100%', maxWidth: 360, backgroundColor: '#f5f7fa', borderRadius: 12 },
  levelPopupContent: { padding: 12, gap: 8 },
  wispBonus: { color: wisps.attributes.color, fontWeight: '700' },
  attributeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  attributeName: { flex: 2 },
  modifiedAbilityValue: { color: '#825b00', fontWeight: '800' },
  gearBonus: { color: '#146443', fontWeight: '700' },
  attributeItem: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#b6c9bf', paddingTop: 6, gap: 3 },
  attributeBonus: { color: '#36594c', fontSize: 13 },
  attributeSpend: { width: 48, textAlign: 'center' },
  combatActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 6, minHeight: 44 },
  replayAction: { marginRight: 'auto' },
  abilitiesAction: { marginRight: 'auto' },
  menuButton: { width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  abilities: { backgroundColor: '#315984' },
  equipment: { backgroundColor: '#135544' },
  upgrades: { backgroundColor: '#80551c' },
  menuButtonMuted: { opacity: 0.7 },
  shield: { width: 20, height: 16, marginBottom: 5, borderRadius: 3, backgroundColor: '#fff', alignItems: 'center' },
  shieldTip: { position: 'absolute', width: 15, height: 15, bottom: -4, borderRadius: 3, transform: [{ rotate: '45deg' }], backgroundColor: '#fff' },
  menuIcon: { color: '#fff', fontSize: 23, fontWeight: '700' },
  abilitiesPopup: { position: 'absolute', left: 14, width: '62%', maxWidth: 300, backgroundColor: '#f3f6ef', borderWidth: 1, borderColor: '#c6d5cc', borderRadius: 10, padding: 8, gap: 4 },
  emptyAbilitySlot: { flex: 1 },
  slotButton: { flex: 1, minHeight: 44, gap: 1, justifyContent: 'center', alignItems: 'center', borderRadius: 7, backgroundColor: '#e5eee9' },
  slotButtonSelected: { backgroundColor: '#315984' },
  abilitiesHeader: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 5 },
  abilitiesTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#182321', textAlign: 'center' },
  panelClose: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 },
  abilitySettings: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  autoCastHeader: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  abilityHeaderButtonText: { fontSize: 11, fontWeight: '700', color: '#182321' },
  abilityHeaderButtonTextSelected: { color: '#fff' },
  equipTarget: { padding: 4, margin: -4, gap: 4, borderRadius: 4, backgroundColor: '#f5f7fa' },
  abilityList: { flex: 1 },
  abilityListContent: { gap: 5 },
  abilityCard: { gap: 5, padding: 8, backgroundColor: '#e5eee9', borderColor: '#d2e0d8', borderWidth: 1, borderRadius: 8 },
  autoCastToggle: { minHeight: 28, paddingHorizontal: 7, justifyContent: 'center', alignItems: 'center', backgroundColor: '#e5eee9', borderRadius: 6 },
  rewards: { position: 'absolute', left: '22%', right: '22%', alignItems: 'center', gap: 2, zIndex: 1 },
  xpReward: { color: '#4b3aa2', fontWeight: '700', fontSize: 14, textAlign: 'center' },
  majorReward: { fontSize: 19 },
  fighters: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  playerGlyph: { fontSize: 37 },
  playerSprite: { alignItems: 'center' },
  familiarFlank: { width: 72, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  familiarSlot: { width: 34, height: 26, alignItems: 'center', justifyContent: 'center' },
  familiarSprite: { width: 26, height: 24, alignItems: 'center', justifyContent: 'center' },
  familiarGlyph: { fontSize: 17 },
  impactGlyph: { color: '#b76320', fontSize: 15, lineHeight: 17, textAlign: 'center', includeFontPadding: false },
  familiarImpact: { position: 'absolute', top: -9 },
  autoImpact: { position: 'absolute', top: -9 },
  tapImpactOrigin: { position: 'absolute', top: 0, left: 0 },
  tapImpact: { width: tapImpactSize, height: tapImpactSize, fontSize: 32, lineHeight: tapImpactSize },
  quantity: { flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#f5f7fa' },
  enhancementName: { flex: 1 },
  quantityBar: { flexDirection: 'row', gap: 3, paddingHorizontal: 5, paddingVertical: 5 },
  quantityText: { color: '#16372d', fontSize: 12, fontWeight: '700' },
  quantitySelected: { backgroundColor: '#c3dacc', borderWidth: 1, borderColor: '#135544' },
  familiarShopRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  familiarDetailsButton: { flex: 1, minHeight: 44, justifyContent: 'center' },
  enhancementReady: { color: '#80551c', fontWeight: '700' },
  familiarBuy: { width: '43%', minHeight: 44, justifyContent: 'center' },
  familiarDetails: { gap: 3, padding: 5, borderRadius: 8, backgroundColor: '#f5f7fa' },
  label: { fontSize: 13, color: '#42544f' },
  stat: { fontSize: 14, fontWeight: '600', color: '#182321', fontVariant: ['tabular-nums'] },
  message: { minHeight: 17, fontSize: 13, color: '#135544' },
  button: { flex: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 6, borderRadius: 8, backgroundColor: '#135544' },
  buttonHighlighted: { borderWidth: 2, borderColor: '#e3a222' },
  buttonAutomatedHighlighted: { borderTopColor: '#e3a222' },
  compactButton: { flex: 0, minHeight: 36, paddingHorizontal: 12 },
  denseButton: { flex: 0, minHeight: 40, paddingHorizontal: 3 },
  denseButtonText: { fontSize: 11 },
  buttonPressed: { backgroundColor: '#0a4133' },
  buttonDisabled: { backgroundColor: '#e1e9e5' },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 13, textAlign: 'center' },
  buttonTextDisabled: { color: '#42544f' },
  shopOverlay: { ...StyleSheet.absoluteFill, zIndex: 10 },
  shop: { position: 'absolute', right: 14, left: '50%', backgroundColor: '#e5eee9', borderTopLeftRadius: 10, borderBottomLeftRadius: 10 },
  shopContent: { padding: 8, gap: 6 },
  weaponShopItem: { gap: 4 },
  shopItem: { gap: 4, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#b6c9bf' },
});
