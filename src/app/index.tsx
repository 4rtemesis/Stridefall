import { CombatBuffs } from '../components/CombatBuffs';
import { characterBuffs } from '../dungeon/buffs';
import { damageTypes, regionAffinity, affinityPercent, statusImmunities } from '../dungeon/affinities';
import { Expeditions, Proficiency } from '../components/Expeditions';
import { away, minute as expeditionMinute, buffs as expeditionEffects, expeditionsUnlocked, unspent, type Buff, type Roster } from '../dungeon/expeditions';
import { classes, classAvailable, playableClasses } from '../dungeon/classes';
import { memo, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, Animated, AppState, BackHandler, Easing, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { openHealthConnectSettings } from 'react-native-health-connect';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dpsWindowSeconds, readDps, type DamageSample } from '../dungeon/damageWindow';
import { advanceFamiliarAttacks, bladeNames, describeBlade, nextBlade, purchasedBladeRank, shopFamiliars, familiars, familiarLevelCap, familiarOffer, type Familiar, type FamiliarHits, type FamiliarId, type FamiliarProgress, type PurchaseQuantity } from '../dungeon/familiars';
import { formatDuration, formatFamiliarCost, formatShopCost, formatValue } from '../dungeon/format';
import type { OfflineSummary } from '../dungeon/offline';
import { comboWindow, stepsPerAttempt } from '../dungeon/runes';
import { CharacterPortrait } from '../components/ArmoryKit';
import { EquipmentPanel, FragmentLine, LootPrompt } from '../components/EquipmentPanel';
import { catalogItem, fragmentRarities, title, enchantingLevel, type CraftTarget, type GearAction, type SalvageSelection } from '../dungeon/equipment';
import { rollWisp, wispBalance, wispDelay, wisps, type Wisp } from '../dungeon/wisps';
import { accessLevel, addEchoes, autoCastLevel, echoPowerUnits, legacyThresholds, type Echoes, prestigeLevel, nextPrestigeMilestone, prestigeBalance, stepsPerCharge, ultimateWallet } from '../dungeon/balance';
import { globalCooldownMs, resourceName, weaponHitPreview, autoHitDps, attributeUnlock, weaponType, abilities, abilityBuffEndsAt, abilityCost, abilityDescription, activeSet, beastmasterActive, combatInterval, combatRageCapacity, classAbilities, abilityReady, familiarCombatStats, attackDamage, autoCastSlots, currentEncounter, resolveAttack, levelProgress, nextAutoCast, pendingPoints, rageCapacity, upgradeCost, type Ability, type Attribute, type AutoCastMode, type DamageHit, type Progress, type Upgrade } from '../dungeon/progression';
import { expeditionAction, type ExpeditionAction, startPuzzle, moveRune, transmute, acknowledgeTutorial, acknowledgeEquipment, attack, collectWisp, convertEquipmentFragments, selectPortrait, toggleAutoSalvage, craftEquipment, salvageEquipment, dismissAbility, equipmentAction, loadDungeon, pauseDungeon, prestigeDungeon, purchaseUpgrade, replayDungeon, resetAttributes, resetDungeon, setFamiliarQuantity, setAbilitySlot, setAutoCast, spendAttribute, type CombatAction } from '../dungeon/save';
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
  ['fullRage', 'At full resource', 'Full'],
] as const;
const autoCastColors: Record<AutoCastMode, string> = { available: '#ae3155', fullRage: '#7542b5' };

const familiarQuantities = [1, 10, 100, 'max'] as const;
const familiarSpeedFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });


function combatRows(progress: Progress, now: number, familiarDps: number): [string, string | number | bigint][] {
  const normalHit = (action: 'normal' | 'auto') => weaponHitPreview(progress,action,now);
  return [
    ['Tap damage', normalHit('normal')],
    ['Auto-attack damage', normalHit('auto')],
    ['Familiar DPS', familiarDps],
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
      {id === 'execute' ? 'All rage' : `${cost} ${resourceName(progress).toLowerCase()}`}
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
type VisibleHit = DamageHit & { id: number; expires: number };
const splashes = {
  50: require('../../assets/combat/resisted.png'),
  100: require('../../assets/combat/normal.png'),
  200: require('../../assets/combat/effective.png'),
};

const statusIcons = {
  burn:['🔥','#f19657'], freeze:['❄','#8de3ff'], bleed:['🩸','#ff7676'],
  poison:['☠','#9be077'], curse:['☾','#c9a0ff'],
} as const;
function EnemyStatuses({p,now,hits}:{p:Progress;now:number;hits:VisibleHit[]}) {
  const stacks={burn:Number(!!p.spellTicks?.some(t=>t.type==='fire')),freeze:(p.freeze?.until ?? 0)>now?p.freeze!.stacks:0,
    bleed:p.bleeds.length,poison:p.poison?.stacks ?? 0,curse:p.curses?.length ?? 0};
  if (!Object.values(stacks).some(Boolean) && !hits.some(hit=>hit.source in statusIcons)) return null;
  return <View pointerEvents="none" style={{paddingTop:22,flexDirection:'row',justifyContent:'center',alignItems:'center',maxWidth:'100%'}}>
    {(Object.keys(statusIcons) as (keyof typeof statusIcons)[]).map(id=>{
      const feedback=hits.filter(hit=>hit.source===id);
      if (!stacks[id] && !feedback.length) return null;
      const [icon,color]=statusIcons[id];
      return <View key={id} style={{width:54,alignItems:'center',justifyContent:'center'}}>
        <Text numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={id+' ×'+stacks[id]} style={{maxWidth:'100%',fontSize:12,opacity:stacks[id]?1:0}}>{icon} ×{formatValue(stacks[id])}</Text>
        {feedback.map(hit=><View key={hit.id} style={{position:'absolute',bottom:'100%',width:'100%',alignItems:'center'}}>
          <FloatingFeedback duration={damageDuration}><Text adjustsFontSizeToFit numberOfLines={1} style={[styles.damageText,{color,fontSize:12}]}>{formatValue(hit.damage)}</Text></FloatingFeedback>
        </View>)}
      </View>;
    })}
  </View>;
}
const rewardDuration = 3000;
const roadmap = ['Warrior','Wizard','Rogue','Enchanting, Rune Matching and Stride Shards','First ring slot','Familiar Expeditions','Second ring slot'];

function echoMultiplier(bank: Echoes, current: Echoes = 0) {
  const numerator = echoPowerUnits(bank), denominator = echoPowerUnits(current);
  const hundredths = (100n * numerator + denominator / 2n) / denominator;
  if (numerator > denominator && hundredths === 100n) return '<1.01×';
  return formatValue(hundredths < 100000n ? Number(hundredths) / 100 : numerator / denominator) + '×';
}

function LegacyOverview({ progress }: { progress: Progress }) {
  const [expanded, setExpanded] = useState(false);
  const { prestigeBonus: bank, pendingPrestige: potential, gear } = progress;
  const after = addEchoes(bank, potential);
  const level = prestigeLevel(bank);
  const milestone = nextPrestigeMilestone(after);
  return <>
    {!progress.prestigeUnlocked && <Text style={styles.stat}>
      Locked · Earn {prestigeBalance.rebirthUnlock} potential Echoes in one run to unlock Rebirth permanently.
    </Text>}
    <Text style={styles.label}>Banked Echoes · {formatValue(bank)} · {echoMultiplier(bank)} damage</Text>
    <Text style={styles.label}>Potential Echoes · {formatValue(potential)}{!progress.prestigeUnlocked && ' / ' + prestigeBalance.rebirthUnlock}</Text>
    <Text style={styles.stat}>After Rebirth · {formatValue(after)} Echoes · {echoMultiplier(after)} damage</Text>
    <Text style={styles.enemy}>{echoMultiplier(after, bank)} current damage</Text>
    <Text style={styles.stat}>Legacy {level} → {prestigeLevel(after)} after Rebirth</Text>
    {milestone ? <>
      <Text style={styles.label}>Legacy {milestone.level} · {BigInt(after).toLocaleString()} / {BigInt(milestone.next).toLocaleString()} projected · {formatValue(milestone.remaining)} to go</Text>
      <View style={styles.xpTrack}>
        <View style={[styles.xpFill, { width: `${milestone.percent}%` }]} />
      </View>
    </> : <Text style={styles.label}>Highest Legacy level reached. Echoes still increase damage.</Text>}
    {(gear.retainedFirstRing || gear.retainedExpeditions || gear.legacyRing) && <Text style={styles.label}>Previously unlocked features are retained.</Text>}
    <Action compact title={expanded ? 'Hide Legacy milestones' : 'View Legacy milestones'} onPress={() => setExpanded(!expanded)} />
    {expanded && <>

      {legacyThresholds.slice(0,roadmap.length).map((cost, i) => <Text key={i} style={i <= level ? styles.stat : styles.label}>
        {i} · {formatValue(cost)} Echoes · {roadmap[i]}
      </Text>)}
    </>}
  </>;
}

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
  const [inspectionId,setInspectionId] = useState<string>();
  const [lastPanel, setLastPanel] = useState(0);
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
  const [damageShown, setDamageShown] = useState<VisibleHit[]>([]);
  const [rewardShown, setRewardShown] = useState<{ id: number; xp: number; kind: 'ordinary' | 'guardian' | 'boss' } | null>(null);
  const feedbackId = useRef(0);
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
  const [attributeError, setAttributeError] = useState(false);
  const syncPending = useRef<Promise<StepSnapshot> | null>(null);
  const [selectedClass, selectClass] = useState<Progress['classId']>();
  const [choosingClass,setChoosingClass]=useState(false);
  const [prestigeOpen, setPrestigeOpen] = useState(false);
  const [prestigeError, setPrestigeError] = useState('');
  const [prestiging, setPrestiging] = useState(false);
  const prestigePending = useRef(false);

  const canTravel=expeditionsUnlocked(progress?.gear);
  const activeEffects=(Object.keys(expeditionEffects) as Buff[]).filter(id=>(progress?.expeditionBuffs?.[id]??0)>clock);
  const completed=progress?.expeditions?.jobs.filter(j=>j.end<=clock).length??0;
  const traveling=!!progress?.expeditions?.jobs.some(j=>j.end>clock);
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
  const refreshTrips=useEffectEvent(()=>{
    const board=progress?.expeditions;
    if(!board||board.refill.length<3||board.refill.some(t=>t<=Date.now())) void tripAction({type:'refresh'}).catch(()=>{});
  });
  useEffect(()=>{
    if(!foreground||!canTravel) return;
    const tick=setInterval(()=>setClock(Date.now()),tripsOpen||activeEffects.length||traveling?1000:15000);
    const initial=tripsOpen?setTimeout(refreshTrips,0):undefined;
    const refresh=tripsOpen?setInterval(refreshTrips,1000):undefined;
    return ()=>{clearTimeout(initial);clearInterval(tick);clearInterval(refresh);};
  },[foreground,canTravel,tripsOpen,activeEffects.length,traveling]);
  const shardsUnlocked = accessLevel(progress?.gear) >= enchantingLevel;
  const shards = Math.floor(runeChargeUnits / stepsPerAttempt);
  useEffect(() => {
    if (!foreground || !shardsUnlocked) return;
    let active = true;
    async function refresh() {
      try {
        const units = await getRuneCharge(provider.id);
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
  }, [runeOpen, foreground, shardsUnlocked]);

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
        for (const { source } of result.hits) {
          const familiar = familiars.find(f => f.id === source);
          if (!familiar || time < (nextFamiliarImpact.current[familiar.id] ?? 0)) continue;
          nextFamiliarImpact.current[familiar.id] = time + combatImpactDuration;
          flashImpact(familiarImpacts[familiar.index]);
        }
        if (action === 'auto') flashImpact(autoImpact);
        const incoming = result.hits.filter(hit => hit.source === 'character' || hit.source in statusIcons).map(hit => ({ ...hit, id: ++feedbackId.current, expires: time + damageDuration }));
        if (incoming.length) {
          setDamageShown(previous => [
            ...previous.filter(old => old.expires > time && (old.source !== 'character' || !incoming.some(hit => hit.source === old.source && hit.tier === old.tier))),
            ...incoming,
          ]);
          clearTimeout(damageTimer.current);
          damageTimer.current = setTimeout(() => setDamageShown([]), damageDuration);
        }
      }
      const newItems = result.rolls?.flatMap(loot=>loot.id ? [loot.id] : []) ?? [];
      if (newItems.length) setLootQueue(queue=>[...new Set([...queue,...newItems])]);
      const gains = fragmentRarities.flatMap(r => result.loot?.fragments?.[r] ? ['+' + result.loot.fragments[r] + ' ' + title(r) + ' frag.'] : []);
      if (result.loot?.scraps) gains.unshift('+' + result.loot.scraps + ' scraps');
      if (gains.length) {
        showScraps(gains.join(' · '));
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
      const next = await equipmentAction(provider.id, action, id);
      setProgress(next);
      if (action === 'salvage') setLootQueue(queue => queue.filter(key => next.gear.owned[key]));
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

  async function handleCraft(target: CraftTarget, revision: number) {
    setGearError('');
    try {
      const result = await craftEquipment(provider.id, target, revision);
      setProgress(result.progress);
      if (result.salvaged) {
        const materials = [result.scraps + ' scraps', ...fragmentRarities.flatMap(r =>
          result.fragments?.[r] ? [result.fragments[r] + ' ' + r + ' fragments'] : [])];
        Alert.alert('Crafted item auto-salvaged', catalogItem(result.salvaged)?.name + '\nRecovered ' + materials.join(' + '));
      } else if (!result.id) setGearError('Crafting unavailable. Check the updated inventory and balances.');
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
    setDamageShown([]);
    setRewardShown(null);
  }

  async function startRun(fromScratch = false, selected:Progress['classId']='warrior') {
    try {
      const nextRun = fromScratch ? await resetDungeon(provider.id,selected) : await replayDungeon(provider.id);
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
      const result = await prestigeDungeon(provider.id, progress, stepBalance,selectedClass ?? progress.classId);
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
      'This returns you to Forest Path at level 1 and clears campaign progress, equipment, scraps, fragments, Aether, and Echoes. This also clears Rune Dust, saved boards, Stride Shards, expeditions and Proficiency. You keep your ultimate charges.',
      [
        { text: 'Cancel', style: 'cancel' },
        {text:'Restart',style:'destructive',onPress:()=>progress?.wizardUnlocked ? Alert.alert('Choose your class','',playableClasses.filter(id=>classAvailable(progress,id,progress.prestigeBonus)).map(id=>({text:title(id),onPress:()=>void startRun(true,id)})),{cancelable:true}) : void startRun(true)},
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

  const lastCooldown = Math.max(progress?.globalCooldownUntil ?? 0,progress?.sliceUntil ?? 0,progress?.adrenalineUntil ?? 0,progress?.relentlessUntil ?? 0,progress?.attunement?.until ?? 0,progress?.overload?.until ?? 0,progress?.calmUntil ?? 0,progress?.freeze?.until ?? 0,progress?.flurryStacks ? progress.manualAt + comboWindow : 0, ...Object.values(progress?.wisps ?? {}), wisp?.expires ?? 0,progress?.enrageUntil ?? 0, progress?.keenEdgeUntil ?? 0, progress?.sunder?.until ?? 0, ...Object.values(progress?.cooldowns ?? {}));
  useEffect(() => () => {
    clearTimeout(damageTimer.current);
    clearTimeout(rewardTimer.current);
    clearTimeout(scrapTimer.current);
  }, []);
  const coolingDown = clock < lastCooldown || (progress ? (activeSet(progress) === 'beastmaster' && !beastmasterActive(progress, clock)) : false);
  useEffect(() => {
    if (!coolingDown) return;
    const timer = setInterval(() => setClock(Date.now()), (progress?.globalCooldownUntil ?? 0)>Date.now() ? 100 : 500);
    return () => clearInterval(timer);
  }, [coolingDown,progress?.globalCooldownUntil]);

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
  const battling = foreground && !!progress?.hp && !prestigeOpen && !restoring;
  const hasFamiliars = !!progress && Object.keys(progress.familiars).length > 0;
  const curseTick = Math.min(...(progress?.curses ?? []).map(c=>c.nextTick));
  const bleedTick = Math.min(...(progress?.bleeds.map(bleed => Math.min(bleed.nextTick,bleed.until ?? Infinity)) ?? []));
  const sunder = progress?.sunder;
  const sunderSeconds = Math.max(0, Math.ceil(((sunder?.until ?? 0) - clock) / 1000));
  const rageTick = progress?.rageSurge?.nextTick ?? Infinity;
  const enabledSlots = Object.keys(progress?.autoCastBySlot ?? {}).length;
  const unlockedSlots = autoCastSlots(level.level);
  const selectedAutoCastMode = selectedAbilitySlot === null ? undefined : progress?.autoCastBySlot[selectedAbilitySlot];
  const autoCasting = battling && unlockedSlots > 0 && enabledSlots > 0;
  const availableAbilities = classAbilities(progress?.classId).filter(ability => level.level >= abilities[ability].level);
  const run = progress?.runNumber;
  const timedAttack = useEffectEvent(fight);
  useEffect(() => {
    if (!battling || wisp) return;
    const timer = setTimeout(() => {
      wispClaimed.current = false;
      const now = Date.now();
      setClock(now);
      showWisp({ type: rollWisp(), expires: now + wispBalance.catchMs });
    }, wispDelay());
    return () => clearTimeout(timer);
  }, [battling, wisp, run]);

  useEffect(() => {
    if (!wisp) return;
    const timer = setTimeout(() => showWisp(null), battling ? Math.max(0, wisp.expires - Date.now()) : 0);
    return () => clearTimeout(timer);
  }, [battling, wisp, run]);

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
    const now=Date.now();
    const familiarHits = advanceFamiliarAttacks(progress.familiars, remainder, elapsedMs,id=>{
      if(away(progress.expeditions,id,now)) return 0;
      const latest=Math.max(now-elapsedMs,...(progress.expeditions?.jobs??[]).filter(j=>j.team.includes(id)&&j.end<=now).map(j=>j.end));
      return Math.max(0,now-latest);
    });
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
  const canUpgrade = !!progress && (progress.essence >= weaponCost || shopFamiliars(progress.familiars).some(familiar => {
    const state = progress.familiars[familiar.id];
    const offer = familiarOffer(familiar, state?.level ?? 0, 1, progress.essence,progress.expeditions?.roster[familiar.id]?.rank);
    const blade = nextBlade(familiar, state);
    if (blade?.unlocked && progress.essence >= blade.cost) return true;
    return (offer.count > 0 && offer.cost <= progress.essence) || familiar.enhancements.some(({ level, cost }) =>
      !!state && state.level >= level && !state.enhancements.includes(level) && cost <= progress.essence);
  }));
  const offlineCombat = offline?.combat;
  const familiarDps = progress && (statsOpen || shopOpen) ? familiarCombatStats(progress, clock) : null;
  const { charges, partialSteps } = ultimateWallet(stepBalance);
  const ultimateReady = battling && charges > 0 && !shopOpen && !abilitiesOpen && !equipmentOpen
    && !statsOpen && !tripsOpen && !runeOpen && !offline;
  function finishTutorial(id: string) {
    if (progress && !progress.tutorials.includes(id)) {
      void acknowledgeTutorial(provider.id, id).then(setProgress).catch(() => setMessage('Could not save tutorial.'));
    }
  }
  function visitEquipment(itemId?: string) {
    if (itemId) setLastPanel(1);
    setInspectionId(itemId);
    setGearError('');
    setAttributeError(false);
    if (!itemId && points) finishTutorial('attributes');
    if (progress?.gear.firstGuardian) finishTutorial('equipment');
    openEquipment(true);
  }
  const tutorial = progress && level.level === 1 && !progress.tutorials.includes('combat') && !progress.seenAbilities.includes('crush')
    ? { id: 'combat', text: progress.classId === 'rogue' ? 'Use Sinister Strike to Mark an enemy. Energy regenerates over time.' : progress.classId === 'wizard' ? 'Basic attacks are free. Each point of Spirit restores 5 mana every two seconds.' : 'Tap to attack. Taps and automatic attacks build rage. Spend 20 rage on Crush.' }
    : progress && level.level >= attributeUnlock && points > 0 && !progress.tutorials.includes('attributes')
    ? { id: 'attributes', text: 'Open Character to spend your first attribute point.' }
    : progress?.gear.firstGuardian && !progress.tutorials.includes('equipment')
    ? { id: 'equipment', text: 'Open Character and Inventory to manage armor and crafting.' }
    : progress && level.level >= autoCastLevel && !progress.tutorials.includes('autoCast')
      ? { id: 'autoCast', text: 'Open Abilities to set up Auto-Cast for a hotbar slot.' } : null;
  const bonus = progress?.prestigeUnlocked ? progress.pendingPrestige : 0;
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
                ...fragmentRarities.map(r => offlineCombat.fragments[r] ? '+' + offlineCombat.fragments[r] + ' ' + title(r) + ' fragments' : ''),
                offlineCombat.autoSalvaged ? `${offlineCombat.autoSalvaged} auto-salvaged (${[
                  offlineCombat.salvageScraps + ' scraps',
                  ...fragmentRarities.flatMap(r => offlineCombat.salvageFragments[r] ? [offlineCombat.salvageFragments[r] + ' ' + r + ' fragments'] : []),
                ].join(', ')})` : '',
                offlineCombat.prestige ? `+${formatValue(offlineCombat.prestige)} pending Echoes` : '',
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
                ['Run Essence earned', progress.runEssence], ['Total damage dealt', progress.lifetime.damage], ['Total manual taps', progress.lifetime.taps],
                ['Enemies defeated', progress.lifetime.kills], ['Highest dungeon', progress.gear.highestDungeon],
                ['Aether', progress.aether], ['Banked Echoes', progress.prestigeBonus], ['Potential Echoes', progress.pendingPrestige],
                ['Permanent Echo damage', echoMultiplier(progress.prestigeBonus)], ['Legacy level', progress.gear.prestigeLevel],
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
      {progress && canTravel && tripsOpen && <Expeditions p={progress} now={clock} shards={shards} act={tripAction} error={tripError} close={()=>{setTripsOpen(false);void tripAction({type:"release"}).catch(()=>{});}}/>}
      {progress && equipmentOpen && <EquipmentPanel lastPanel={lastPanel} remember={setLastPanel} runes={{units:runeChargeUnits,start: async () => { const next = await startPuzzle(provider.id, progress.gear.sequence); setProgress(next); if (next.gear.sequence > progress.gear.sequence) setRuneChargeUnits(value => Math.max(0, value - stepsPerAttempt)); await synchronize(); },
        move: async (a,b) => { const puzzle = progress.gear.puzzle; if (puzzle) setProgress(await moveRune(provider.id, puzzle.id, puzzle.moves, a,b)); },
        exchange: async (from,to) => setProgress(await transmute(provider.id, from,to))}} onAutoSalvage={async option => {
          try { setProgress(await toggleAutoSalvage(provider.id, option)); setGearError(''); }
          catch { setGearError('Could not save auto-salvage settings.'); }
        }} onSalvage={handleSalvage} initialItem={inspectionId} onRunes={openRunes}
        p={progress} clock={clock} attributeError={attributeError}
        allocate={allocate} reset={() => confirmRespec(progress)}
        pick={async id => {
          setGearError('');
          try { setProgress(await selectPortrait(provider.id, id)); }
          catch { setGearError('Could not save the portrait.'); }
        }}
        convert={async (tier, count, revision) => {
          setGearError('');
          try {
            const next = await convertEquipmentFragments(provider.id, tier, count, revision);
            setProgress(next);
            if ((next.gear.forgeRevision ?? 0) === revision) setGearError('Conversion unavailable. Check your balances.');
          } catch { setGearError('Could not convert fragments.'); }
        }} message={gearError} act={handleGear} onCraft={handleCraft} close={closeEquipment} />}
      <EffectTicks active={battling} nextTick={progress?.poison ? Math.min(progress.poison.nextTick, progress.poison.until) : Infinity} run={run} onTick={() => fight('poison')} />
      <EffectTicks active={battling} nextTick={progress?.classId==="rogue" ? (progress.energyAt ?? clock)+1000 : progress?.manaTickAt ?? Infinity} run={run} onTick={()=>fight(progress?.classId==='rogue' ? 'energyTick' : 'manaTick')} />
      <EffectTicks active={battling} nextTick={Math.min(...(progress?.spellTicks ?? []).map(t=>t.at))} run={run} onTick={()=>fight('spellTick')} />
      <EffectTicks active={battling} nextTick={curseTick} run={run} onTick={()=>fight('curse')} />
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
                <FragmentLine fragments={progress.gear.fragments} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.stat} accessibilityLabel={`Scraps ${formatValue(progress.gear.scraps)}`}>{'\u2699\uFE0E'} {formatValue(progress.gear.scraps)}</Text>
                <View style={styles.equipmentTools}>
                  {shardsUnlocked && <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.stat, styles.shards]}
                    accessibilityLabel={`Stride Shards ${shards}`}>◈ {formatValue(shards)}</Text>}
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Level ${level.level}, ${points} attribute points available`}
                accessibilityHint="Open Character to spend points"
                onPress={() => visitEquipment()}
                style={styles.levelBlock}
              >
                <CharacterPortrait portrait={progress.gear.portrait} level={level.level} points={points} />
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
                <Text style={styles.stat} accessibilityLabel={`Tap damage ${formatValue(weaponHitPreview(progress, 'normal', clock))}`}>{'\u{1F5E1}\uFE0E'} {formatValue(weaponHitPreview(progress, 'normal', clock))}</Text>
                <Text style={styles.stat} accessibilityLabel={`DPS ${formatValue(dps)}`} accessibilityHint={`Average damage over ${dpsWindowSeconds} seconds`}>{'\u2694\uFE0E'} {formatValue(dps)}</Text>
                <Animated.Text numberOfLines={1} style={[styles.essenceTotal,{transform:[{scale:siphon.interpolate({inputRange:[0,.7,.85,1],outputRange:[1,1,1.08,1]})}]}]} accessibilityLabel={`Essence ${formatValue(progress.essence)}`}>✦ {formatValue(progress.essence)}</Animated.Text>
              </Pressable>
            </View>
          )}
          {tutorial && !offline && !equipmentOpen && !shopOpen && !abilitiesOpen && <Pressable accessibilityRole="button" accessibilityLabel={tutorial.text + ' Dismiss tip.'} onPress={() => finishTutorial(tutorial.id)} style={styles.tutorial}>
            <Text style={styles.stat}>{tutorial.text}  ×</Text>
          </Pressable>}
          <Text pointerEvents="none" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.dungeonLine}>
            {encounter ? `D${(progress?.dungeonIndex ?? 0) + 1} · ${encounter.dungeon.name} / Floor ${encounter.floorIndex + 1} / ${encounter.encounterIndex + 1}` : 'Dungeon 1'}
          </Text>
          {encounter && <EnemyAffinities region={encounter.dungeon.id} enemy={encounter.enemy.name}/>}
          {progress && <CombatBuffs buffs={characterBuffs(progress,clock)} now={clock}/>}
        </View>
        {progress && encounter ? (
          <>
            <View pointerEvents="box-none" style={styles.battleBody}
              onLayout={({ nativeEvent: { layout: { width, height, y } } }) => setBattleArea({ width, height, y })}>
              <View pointerEvents="box-none" style={styles.equipmentAction}>
                {pendingLoot && !equipmentOpen && !offline && <LootPrompt id={pendingLoot} open={() => { setLootQueue(queue => queue.filter(id => id !== pendingLoot)); visitEquipment(pendingLoot); }} />}
                {!!scrapReward && <Text pointerEvents="none" style={styles.label}>{scrapReward}</Text>}
              </View>
              {wisp && battling && !equipmentOpen && !offline && !shopOpen && <MovingWisp type={wisp.type} area={battleArea} onCatch={() => void handleWisp()} />}
              <UltimateButton ready={ultimateReady} balance={stepBalance}
                damage={resolveAttack(progress, 'ultimate', stepsPerCharge, clock)?.damage ?? 0n}
                fire={() => void fight('ultimate')} />
              <View pointerEvents="box-none" style={styles.arenaRow}>
                <View pointerEvents="none" style={styles.arena}>
                  <View style={styles.damageSlot}>
                    {damageShown.filter(hit=>hit.source==='character').map(hit => {
                      const x=50, y=0;
                      const otherTiers = damageShown.filter(other => other.source === hit.source && other.tier < hit.tier);
                      return (
                        <View key={hit.id} style={[styles.hitAnchor, { left: `${x}%`, bottom: y + otherTiers.length * 18 }]}>
                          <FloatingFeedback duration={damageDuration}>
                            <View style={[styles.hitSplash, hit.tier > 0 && styles.criticalSplash]}>
                              <Image resizeMode="stretch" style={styles.hitBackground} source={splashes[hit.affinity]} />
                              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.damageText, hit.tier > 0 && styles.criticalText, hit.tier === 2 && styles.supercritText]}>{formatValue(hit.damage)}</Text>
                            </View>
                          </FloatingFeedback>
                        </View>
                      );
                    })}
                  </View>
                  {progress.hp > 0 ? (
                    <>
                      {encounter.enemy.kind !== 'ordinary' && (
                        <Text style={styles.label}>{encounter.enemy.kind === 'boss' ? 'Final boss' : 'Floor guardian'}</Text>
                      )}
                      <Text style={styles.enemy}>{encounter.enemy.name}</Text>
                      <Text style={styles.stat}>{formatValue(progress.hp)} / {formatValue(encounter.enemy.hp)} HP</Text>
                      <EnemyStatuses p={progress} now={clock} hits={damageShown}/>
                      <View style={styles.healthRow}>
                        <View style={styles.healthTrack}>
                          <View style={[styles.healthFill, { width: `${Number(progress.hp * 10000n / encounter.enemy.hp) / 100}%` }]} />
                        </View>
                        {(progress.mark || sunderSeconds > 0) && (
                          <View style={styles.enemyEffects}>
                            {progress.mark && <Text style={styles.label}>🎯 Mark{progress.mark.reapplications ? ' · '+progress.mark.reapplications+' renewals' : ''}</Text>}
                            {sunder && sunderSeconds > 0 && (
                              <Text accessibilityLabel={`${abilities.sunder.name}, ${sunder.stacks} stacks, ${sunderSeconds} seconds left`} style={styles.sunderEffect}>
                                {abilities.sunder.icon} {sunder.stacks} {sunderSeconds}s
                              </Text>
                            )}
                          </View>
                        )}
                      </View>
                      <Fighters siphon={siphon} progress={Object.fromEntries(Object.entries(progress.familiars).filter(([id])=>!away(progress.expeditions,id as FamiliarId,clock)))} impacts={familiarImpacts} autoImpact={autoImpact} />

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
                  <MenuAction kind="abilities" label="Open abilities" expanded={abilitiesOpen} onPress={() => { setAbilitiesError(false); selectAbilitySlot(0); if (level.level >= autoCastLevel) finishTutorial('autoCast'); setAbilitiesOpen(true); }} />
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
              {availableAbilities.filter(option => abilities[option].level > 1 && !progress.seenAbilities.includes(option)).slice(0, 1).map(option => (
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
                    const gcd=globalCooldownMs(progress,option);
                    const gcdFraction=gcd ? Math.min(1,Math.max(0,((progress.globalCooldownUntil ?? 0)-clock)/gcd)) : 0;
                    const ready = abilityReady(progress, option, clock);
                    const showTip = !progress.seenAbilities.includes(option);
                    const autoCastMode = unlockedSlots ? progress.autoCastBySlot[slot] : undefined;
                    const cost = option === 'execute' ? 'All rage' : `${abilityCost(progress, option,clock)} ${resourceName(progress).toLowerCase()}`;
                    const status = option==='ambush' && progress.hp*100n<encounter.enemy.hp*90n ? 'Needs ≥90% HP' : progress.classId !== 'warrior' && progress.rage < abilityCost(progress,option,clock) ? 'Need '+cost : seconds > 0 ? `${seconds}s${buffActive ? ' active' : ''}`
                      : option === 'exploit' && !progress.exploitReady ? 'Need crit'
                      : option === 'bloodFrenzy' && !progress.bleeds.length ? 'Need bleed' : cost;
                    return (
                      <View key={slot} style={[styles.hotbarSlot, abilityTip === slot && styles.hotbarSlotRaised]}>
                        {abilityTip === slot && <View pointerEvents="none" style={[styles.hotbarTip, slot < 2 ? styles.hotbarTipLeft : slot > 2 ? styles.hotbarTipRight : styles.hotbarTipCenter]}>
                          <AbilityTitle progress={progress} id={option} />
                          <AbilityDetails progress={progress} id={option} />
                        </View>}
                        <Action title={ability.name} subtitle={status}
                        accessibilityLabel={`${ability.name}, ${ready ? 'ready, ' : ''}${status}${autoCastMode ? `, Auto-Cast ${autoCastMode === 'fullRage' ? 'at full resource' : 'when available'}` : ''}`}
                        autoCastMode={autoCastMode}
                        highlighted={(option === 'exploit' && progress.exploitReady) || (option === 'bloodFrenzy' && ready) || buffActive}
                        onLongPress={() => setAbilityTip(slot)}
                        onPressOut={() => setAbilityTip(null)}
                        muted={!ready}
                        onPress={() => { if (ready) void fight(option); else if (showTip) void hideTip(option); }}
                        />
                        {gcdFraction>0 && <View pointerEvents="none" style={{position:'absolute',bottom:0,left:0,height:4,width:`${gcdFraction*100}%`,backgroundColor:'#609a89'}}/>}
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
            accessibilityLabel={resourceName(progress)}
            accessibilityValue={{ min: 0, now: shownRage, max: rageCap }}
            style={styles.rageTrack}
          >
            <View style={[styles.rageFill, progress?.classId==="rogue" && {backgroundColor:"#e9bd46"}, progress?.classId === "wizard" && {backgroundColor:"#80b9ee"}, { width: `${100 * shownRage / rageCap}%` }]} />
            <Text style={styles.rageText}>{resourceName(progress)} {formatValue(shownRage)} / {formatValue(rageCap)}</Text>
          </View>
        )}
        {progress && abilitiesOpen && (
          <View style={styles.shopOverlay}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close abilities" style={StyleSheet.absoluteFill} onPress={() => setAbilitiesOpen(false)} />
            <View style={[styles.combatPopup, { left: 14 }, { top: battleArea.y, height: battleArea.height + 10 }]}>
              <View style={styles.row}>
                {progress.abilitySlots.map((ability, slot) => {
                  const mode = !!unlockedSlots && progress.autoCastBySlot[slot];
                  return (
                    <Pressable key={slot} accessibilityRole="button"
                      accessibilityLabel={`Slot ${slot + 1}, ${ability ? abilities[ability].name : 'empty'}${mode ? ', Auto-Cast on' : ''}`}
                      accessibilityState={{ selected: selectedAbilitySlot === slot }}
                      onPress={() => { selectAbilitySlot(slot); if (level.level >= autoCastLevel) finishTutorial('autoCast'); }}
                      style={[styles.slotButton, selectedAbilitySlot === slot && styles.slotButtonSelected, mode && { borderWidth: 2, borderColor: autoCastColors[mode] }]}>
                      <Text style={[styles.stat, selectedAbilitySlot === slot && styles.buttonText]}>{slot + 1}</Text>
                      {ability && <Text style={styles.label}>{abilities[ability].icon}</Text>}
                    </Pressable>
                  );
                })}
              </View>
              <View style={[styles.abilitySettings,{flexDirection:'row',alignItems:'center',gap:8}]}>
                <Text style={styles.label}>Autocast {enabledSlots}/{unlockedSlots}</Text>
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
                        style={styles.equipTarget}>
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
            <View style={[styles.combatPopup, styles.shop, { top: battleArea.y, height: battleArea.height + 10 }]}>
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
                      <Text style={styles.stat}>{'\u2694'} Infusion {familiars.some(f => nextBlade(f, progress.familiars[f.id])?.unlocked) ? ' · Blade available' : ''} {weaponDetailsOpen ? '\u25b4' : '\u25be'}</Text>
                      <Text style={styles.label}>Lv. {progress.weaponUpgrades}</Text>
                      <Text style={styles.label}>{formatValue(weaponHitPreview(progress,'normal',clock))} {title(weaponType(progress))}</Text>
                    </Pressable>
                    <View style={styles.familiarBuy}>
                      <Action dense title={`${formatShopCost(weaponCost)} ✦`}
                        accessibilityLabel={`Infuse weapon for ${formatShopCost(weaponCost)} essence`}
                        disabled={progress.essence < weaponCost} onPress={() => void upgrade('weapon')} />
                    </View>
                  </View>
                  {weaponDetailsOpen && (
                    <View style={styles.familiarDetails}>
                      <Text style={styles.stat}>Auto hit DPS {formatValue(autoHitDps(progress,clock))}</Text>
                      {familiars.map(familiar => {
                        const { id, damageType } = familiar;
                        const state = progress.familiars[id];
                        const rank = purchasedBladeRank(state);
                        const offer = nextBlade(familiar, state);
                        const affinity = affinityPercent(regionAffinity(currentEncounter(progress).dungeon.id),damageType);
                        return <View key={id} style={styles.familiarShopRow}>
                          <Text style={[styles.label, styles.enhancementName]}>{familiar.glyph} {bladeNames[id]}{'\n'}
                            {affinity > 100 ? '↑ ' : affinity < 100 ? '↓ ' : ''}{damageTypes[damageType][1]} {title(damageType)} · Rank {rank}{'\n'}
                            {rank>0 ? describeBlade(id,rank) : 'Unowned'}
                            {offer && '\n' + familiar.name + ' Lv. ' + offer.level + ' · ' + formatFamiliarCost(offer.cost) + ' Essence · ' + (progress.essence >= offer.cost ? 'Affordable' : 'Need Essence')}
                          </Text>
                          <View style={styles.familiarBuy}>
                            {rank > 0 && <Action compact title={progress.equippedBlade === id ? 'Unequip' : 'Equip'} onPress={() => void upgrade({familiar:id,equipBlade:progress.equippedBlade!==id})}/>}
                            {offer?.unlocked && <Action compact title={(rank ? 'Upgrade to ' : 'Buy rank ') + offer.rank}
                              disabled={progress.essence < offer.cost} onPress={() => void upgrade({ familiar: id, blade: true })} />}
                          </View>
                        </View>;
                      })}
                      <Text style={styles.label}>{formatValue(weaponHitPreview({...progress,weaponUpgrades:progress.weaponUpgrades+1},'normal',clock))} dmg after upgrade</Text>
                    </View>
                  )}
                </View>
                <FamiliarShop campaign={progress} now={clock} roster={canTravel?progress.expeditions?.roster:undefined} progress={progress.familiars} quantity={progress.familiarQuantity ?? 1} combat={familiarDps!} essence={progress.essence} onPurchase={upgrade} />
                <View style={styles.shopItem}>
                  <Action compact title="Rebirth" onPress={() => { setPrestigeError(''); selectClass(progress.classId); setChoosingClass(false); setPrestigeOpen(true); }} />
                  <Action compact title="Restart from scratch" onPress={confirmRestart} />
                </View>
                {shopError && <Text accessibilityLiveRegion="polite" style={styles.label}>Could not save the upgrade. Try again.</Text>}
              </ScrollView>
            </View>
          </View>
        )}
      </View>
      {progress && prestigeOpen && (
        <Modal transparent visible animationType="fade" onRequestClose={() => { if (!prestigePending.current) setPrestigeOpen(false); }}>
          <View style={styles.modalBackdrop}>
            <ScrollView style={styles.levelPopup} contentContainerStyle={styles.levelPopupContent} bounces={false}>
              <Text accessibilityRole="header" style={styles.enemy}>{choosingClass ? "Choose your class" : "Rebirth"}</Text>
              {!choosingClass && <>
              <LegacyOverview progress={progress} />
              {progress.prestigeUnlocked && !bonus && <Text style={styles.label}>Siphon Essence to earn Echoes.</Text>}
              <Text style={styles.label}>Highest dungeon reached: {progress.gear.highestDungeon}</Text>
              <Text style={styles.label}>Keeps equipment, enchantments, Dust, crafting scraps, fragments, rarity unlocks, Echoes, Aether, and Stride Shards. Proficiency and expeditions carry over.</Text>
              <Text style={styles.label}>Resets dungeon progress, Essence, levels, allocated points, infusions, familiars, ability access, autocast assignments, active buffs and class resource.</Text>
              <Text style={styles.stat}>Lose {charges.toLocaleString()} unused ultimate {charges === 1 ? 'charge' : 'charges'} and {partialSteps.toLocaleString()} steps of partial progress.</Text>
              </>}
              {prestigeError !== '' && <Text accessibilityLiveRegion="polite" style={styles.message}>{prestigeError}</Text>}
              {choosingClass && playableClasses.map(id=>{
                const entry=classes[id], available=classAvailable(progress,id,addEchoes(progress.prestigeBonus,bonus));
                return <Pressable key={id} accessibilityRole="radio" accessibilityState={{checked:selectedClass===id,disabled:!available}}
                  disabled={!available || prestiging} onPress={()=>selectClass(id)} style={[styles.shopItem,selectedClass===id && {borderColor:'#347664',borderWidth:2}]}>
                  <Text style={styles.stat}>{entry.icon} {title(id)} · {entry.resource}{selectedClass===id ? ' ✓' : ''}</Text>
                  <Text style={styles.label}>{entry.description}</Text>
                  {!available && <Text style={styles.label}>Unlocks at Prestige {entry.level} · {formatValue(legacyThresholds[entry.level])} Echoes</Text>}
                </Pressable>;
              })}
              <Action compact title={prestiging ? 'Rebirthing…' : choosingClass ? 'Confirm Rebirth' : 'Rebirth'} disabled={!bonus || prestiging}
                onPress={()=>!choosingClass && classAvailable(progress,'wizard',addEchoes(progress.prestigeBonus,bonus)) ? setChoosingClass(true) : void confirmPrestige()} />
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
    timer = setTimeout(dispatch, Math.max(0,delay));
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, nextTick, run]);
  return null;
}

function EnemyAffinities({region,enemy}:{region:string;enemy:string}) {
  const {weak,resistant}=regionAffinity(region);
  const immune=statusImmunities(enemy);
  const summary=[weak.length && '↑ '+weak.map(t=>damageTypes[t][1]).join(' '),resistant.length && '↓ '+resistant.map(t=>damageTypes[t][1]).join(' '),immune.length && '⛨ '+immune.map(title).join('/')].filter(Boolean).join('  ') || 'Neutral';
  return <Pressable accessibilityRole="button" accessibilityLabel={'Inspect affinities of '+enemy} onPress={()=>Alert.alert(enemy,[
    'Weak (200%): '+(weak.map(t=>damageTypes[t][1]+' '+title(t)).join(', ') || 'None'),
    'Resistant (50%): '+(resistant.map(t=>damageTypes[t][1]+' '+title(t)).join(', ') || 'None'),
    'Status immunity: '+(immune.map(title).join(', ') || 'None'),
  ].join('\n'))}><Text style={styles.label}>{summary} ⓘ</Text></Pressable>;
}

function FamiliarShop({ roster, progress, quantity, combat, essence, onPurchase, campaign, now }: {
  campaign:Progress; now:number;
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
      {shopFamiliars(progress).map(familiar => {
        const { id, glyph, name, enhancements } = familiar;
        const state = progress[id];
        const stats = combat.rows[familiar.index];
        const trip=away(campaign.expeditions,id,now);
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
                  {level ? `Lv. ${level}` : 'Recruit'} · {title(familiar.damageType)}
                  {hasEnhancement && <Text style={styles.enhancementReady}> {'\u2726'}</Text>}
                </Text>
                {trip && <Text style={styles.label}>On expedition · {Math.ceil((trip.end-now)/expeditionMinute)}m left</Text>}
                {level > 0 && !trip && <Text style={styles.label}>{formatValue(stats.dps)} DPS ({totalDps ? (stats.dps / totalDps * 100).toFixed(1) : 0}%)</Text>}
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
                <Text style={styles.label}>Echo-bound · {title(familiar.range)} · {damageTypes[familiar.damageType][0]} ({title(familiar.damageType)})</Text>
                {roster && <Proficiency roster={roster} id={id}/>}
                <Text style={styles.label}>{familiarSpeedFormat.format(level ? stats.speed : 1 / familiar.interval)} attacks/s</Text>
                <Text style={styles.label}>{formatValue(stats.damage)} damage/hit</Text>
                {available.map(item => (
                  <View key={item.level} style={styles.familiarShopRow}>
                    <Text style={[styles.label, styles.enhancementName]}>{item.name}{'\n'}{item.multiplier}× damage</Text>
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

const ultimateHoldMs = 1000;

function UltimateButton({ ready, balance, damage, fire }: {
  ready: boolean; balance: number; damage: bigint; fire: () => void;
}) {
  const [fill] = useState(() => new Animated.Value(0));
  const held = useRef(false);
  const reset = useCallback(() => {
    held.current = false;
    fill.stopAnimation();
    fill.setValue(0);
  }, [fill]);
  useEffect(() => reset, [ready, reset]);
  const { charges, partialSteps } = ultimateWallet(balance);
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={`Ultimate, ${charges.toLocaleString()} available, ${partialSteps} of ${stepsPerCharge} steps toward the next charge`}
    accessibilityHint={`Hold for one second to spend one charge and deal ${formatValue(damage)} damage`}
    disabled={!ready}
    delayLongPress={ultimateHoldMs}
    onPressIn={() => {
      held.current = true;
      fill.setValue(0);
      Animated.timing(fill, { toValue: 1, duration: ultimateHoldMs, easing: Easing.linear, useNativeDriver: true }).start();
    }}
    onPressOut={reset}
    onLongPress={() => {
      if (!ready || !held.current) return;
      held.current = false;
      fill.setValue(1);
      fire();
    }}
    style={[styles.ultimate, ready && styles.ultimateReady]}>
    <Animated.View pointerEvents="none" style={[styles.ultimateFill, {
      transform: [{ translateY: fill.interpolate({ inputRange: [0, 1], outputRange: [68, 0] }) }],
    }]} />
    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ultimateText}>{formatCharges(balance)}</Text>
    {ready && <Text style={styles.holdHint}>HOLD</Text>}
  </Pressable>;
}

const menuIcons = { abilities: '\u2726', upgrades: '\u2692\uFE0E' };

function MenuAction({ kind, label, expanded, muted = false, onPress }: {
  kind: keyof typeof menuIcons;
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
      <Text style={styles.menuIcon}>{menuIcons[kind]}</Text>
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
  ultimate: { overflow: 'hidden', alignSelf: 'center', width: 68, height: 68, borderRadius: 34, marginTop: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#70568c', paddingHorizontal: 14, paddingVertical: 5 },
  ultimateReady: { backgroundColor: '#764bb6' },
  ultimateFill: { ...StyleSheet.absoluteFill, backgroundColor: '#351064' },
  holdHint: { color: '#fff', fontSize: 10, letterSpacing: 1, fontWeight: '700' },
  ultimateText: { color: '#fff', fontWeight: '700', fontSize: 20, fontVariant: ['tabular-nums'] },

  header: { gap: 4 },
  playerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  levelBlock: { width: '33%', gap: 3, minHeight: 44, justifyContent: 'center' },
  xpTrack: { minHeight: 21, justifyContent: 'center', borderRadius: 5, overflow: 'hidden', backgroundColor: '#dddff3' },
  xpFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#aeb7ea' },
  xpText: { textAlign: 'center', color: '#29245b', fontSize: 12, fontWeight: '700' },
  equipmentTools: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shards: { color: '#096781', flexShrink: 1 },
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
  arenaRow: { flex: 1, flexDirection: 'row' },
  enemy: { fontSize: 27, fontWeight: '700', color: '#182321', textAlign: 'center' },
  damageSlot: { height: 45, width: '100%', maxWidth: 360 },
  hitAnchor: { position: 'absolute', width: 76, marginLeft: -38, alignItems: 'center' },
  hitSplash: { minWidth: 46, maxWidth: 70, height: 29, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center' },
  criticalSplash: { minWidth: 60, maxWidth: 84, height: 38 },
  hitBackground: { position: 'absolute', width: '100%', height: '100%', alignSelf: 'center', transform: [{ scale: 1.5 }] },
  damageText: { color: '#fff', fontSize: 14, fontWeight: '900', textShadowColor: '#000', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 2, includeFontPadding: false },
  criticalText: { color: '#ffe454', fontSize: 20 },
  supercritText: { color: '#ff9e36' },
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
  attributeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  attributeName: { flex: 2 },
  modifiedAbilityValue: { color: '#825b00', fontWeight: '800' },
  combatActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 6, minHeight: 44 },
  replayAction: { marginRight: 'auto' },
  abilitiesAction: { marginRight: 'auto' },
  menuButton: { width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  abilities: { backgroundColor: '#315984' },
  upgrades: { backgroundColor: '#80551c' },
  menuButtonMuted: { opacity: 0.7 },
  menuIcon: { color: '#fff', fontSize: 23, fontWeight: '700' },
  combatPopup: { position: 'absolute', width: '62%', maxWidth: 300, backgroundColor: '#f3f6ef', borderWidth: 1, borderColor: '#c6d5cc', borderRadius: 10, padding: 8, gap: 4 },
  emptyAbilitySlot: { flex: 1 },
  slotButton: { flex: 1, minHeight: 44, gap: 1, justifyContent: 'center', alignItems: 'center', borderRadius: 7, backgroundColor: '#e5eee9' },
  slotButtonSelected: { backgroundColor: '#315984' },
  abilitySettings: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  autoCastHeader: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  abilityHeaderButtonText: { fontSize: 11, fontWeight: '700', color: '#182321' },
  abilityHeaderButtonTextSelected: { color: '#fff' },
  equipTarget: { gap: 4 },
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
  shop: { right: 14, backgroundColor: '#e5eee9' },
  shopContent: { gap: 6 },
  weaponShopItem: { gap: 4 },
  shopItem: { gap: 4, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#b6c9bf' },
});
