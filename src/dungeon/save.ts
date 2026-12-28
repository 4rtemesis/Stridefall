import { roundRatio, accessLevel } from './balance.ts';
import { allocate, claim, dispatch, refresh, type Trait } from './expeditions';
import { purchasedBladeRank, type FamiliarId } from './familiars';
import { canLearn, type Talent } from './talents';
import type { SQLiteDatabase } from 'expo-sqlite';
import { simulateOffline } from './offline';
import { defaultAutoSalvage, type Rarity, convertFragments, portraits, type Portrait, type FragmentTier, equippedBonuses, addFragments, emptyFragments, attributeIds, changeGear, craft, enchantingLevel, markGearSeen, salvageSelected, type SalvageSelection, type CraftTarget, type GearAction } from './equipment';
import { colors, emptyDust, newBoard, puzzleMove, puzzleMoves, stepsPerAttempt, type Color } from './runes';
import type { Wisp } from './wisps';
import { settleRuneCharge, runeWallet, readAvailableCharge, resetRunSteps, spendCharge, withLedgerTransaction } from '../steps/ledger';
import { currentEncounter, eliteDamagePercent, titanPercent, abilities, upgradeCost, activeSet, allocatePoint, respecAttributes, ascend, catchWisp, combatRageCapacity, assignAbilitySlot, beginNextRun, buyUpgrade, configureAutoCast, levelProgress, migrateCampaign, nextAutoCast, prestigeReward, resolveAttack, serializeCampaign, startCampaign, strike, type Ability, type Attack, type Attribute, type AutoCastMode, type Progress, type Upgrade } from './progression';

export function loadDungeon(provider: string, now = Date.now()) {
  return withLedgerTransaction(async (db) => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS campaign_progress (
        provider TEXT PRIMARY KEY NOT NULL,
        state TEXT NOT NULL
      )
    `);
    const current = await load(db, provider);
    const from = current.offlineSince ?? current.combatSavedAt ?? now;
    const { progress: simulated, summary } = simulateOffline(current, from, now);
    const { offlineSince: _offlineSince, ...active } = advanceClearedDungeon(simulated);
    const progress = refresh({ ...active, combatSavedAt: Math.max(now, from) }, now);
    if (accessLevel(progress.gear) >= enchantingLevel) await enableRunes(db, provider, now);
    await save(db, provider, progress);
    return { progress, runeChargeUnits: await settleRuneCharge(db, provider, now, progress.rhythmSince), charge: await readAvailableCharge(db, provider), summary, away: from < now ? { from, to: now } : undefined };
  });
}

function enableRunes(db: SQLiteDatabase, provider: string, now: number) {
  return db.runAsync('INSERT OR IGNORE INTO step_tracking (provider, started_at) VALUES (?, ?)', runeWallet(provider), now);
}

async function load(db: SQLiteDatabase, provider: string): Promise<Progress> {
  const saved = await db.getFirstAsync<{ state: string }>('SELECT state FROM campaign_progress WHERE provider = ?', provider);
  return saved ? migrateCampaign(JSON.parse(saved.state)) : startCampaign();
}

function save(db: SQLiteDatabase, provider: string, progress: Progress) {
  return db.runAsync(`
    INSERT INTO campaign_progress (provider, state) VALUES (?, ?)
    ON CONFLICT (provider) DO UPDATE SET state = excluded.state
  `, provider, serializeCampaign(progress));
}

function update(provider: string, change: (progress: Progress) => Progress) {
  return withLedgerTransaction(async (db) => {
    const current = await load(db, provider);
    const next = change(current);
    if (next !== current) await save(db, provider, next);
    return next;
  });
}

export function pauseDungeon(provider: string, now = Date.now()) {
  return update(provider, current => current.offlineSince === undefined
    ? { ...current, offlineSince: Math.max(now, current.combatSavedAt ?? now) } : current);
}

export function setFamiliarQuantity(provider: string, quantity: NonNullable<Progress['familiarQuantity']>) {
  return update(provider, current => ({ ...current, familiarQuantity: quantity }));
}

export function purchaseUpgrade(provider: string, expected: Progress, kind: Upgrade) {
  return update(provider, (current) => {
    const actual = kind === 'weapon' ? undefined : current.familiars[kind.familiar];
    const previous = kind === 'weapon' ? undefined : expected.familiars[kind.familiar];
    const sameOffer = kind === 'weapon'
      ? current.weaponUpgrades === expected.weaponUpgrades
      : 'blade' in kind ? purchasedBladeRank(actual) === purchasedBladeRank(previous) && actual?.level === previous?.level
      : 'enhancement' in kind
        ? !actual?.enhancements.includes(kind.enhancement)
        : actual?.level === previous?.level;
    return current.runNumber === expected.runNumber && sameOffer ? buyUpgrade(current, kind) : current;
  });
}

export function resetAttributes(provider: string, expected: Progress) {
  return update(provider, current => current.runNumber === expected.runNumber &&
    current.offlineSince === undefined && current.aether === expected.aether &&
    Object.keys(current.attributes).every(key => current.attributes[key as Attribute] === expected.attributes[key as Attribute])
    ? respecAttributes(current) : current);
}

export function spendAttribute(provider: string, attribute: Attribute, expected: Progress) {
  return update(provider, (current) => current.runNumber === expected.runNumber &&
    attributeIds.every(id => current.attributes[id] === expected.attributes[id]) ? allocatePoint(current, attribute) : current);
}

export function dismissAbility(provider: string, ability: Ability, expected: Progress) {
  return update(provider, (current) => current.runNumber === expected.runNumber &&
    !current.seenAbilities.includes(ability) && levelProgress(current.xp).level >= abilities[ability].level
    ? { ...current, seenAbilities: [...current.seenAbilities, ability] } : current);
}

export function setAutoCast(provider: string, expected: Progress, slot: number, mode: AutoCastMode | null) {
  return update(provider, current => current.runNumber === expected.runNumber
    ? configureAutoCast(current, slot, mode) : current);
}

export function setAbilitySlot(provider: string, expected: Progress, slot: number, ability: Ability | null) {
  return update(provider, current => current.runNumber === expected.runNumber
    ? assignAbilitySlot(current, slot, ability) : current);
}

function advanceClearedDungeon(progress: Progress) {
  return !progress.hp && !progress.offlineFloorCleared ? beginNextRun(progress) : progress;
}

export function replayDungeon(provider: string) {
  return update(provider, beginNextRun);
}

export function resetDungeon(provider: string) {
  return withLedgerTransaction(async db => {
    const current = await load(db, provider);
    const progress = { ...startCampaign(current.runNumber + 1), hasTappedToAttack: current.hasTappedToAttack };
    const wallet = runeWallet(provider);
    await resetRunSteps(db, wallet, Date.now());
    await db.runAsync('DELETE FROM step_tracking WHERE provider = ?', wallet);
    await save(db, provider, progress);
    return progress;
  });
}

export function prestigeDungeon(provider: string, expected: Progress, expectedSteps: number) {
  return withLedgerTransaction(async (db) => {
    const current = await load(db, provider);
    const charge = await readAvailableCharge(db, provider);
    if (current.runNumber !== expected.runNumber || prestigeReward(current) !== prestigeReward(expected) || charge !== expectedSteps) {
      return { progress: current, charge, ascended: false };
    }
    const reborn = ascend(current);
    if (reborn === current) return { progress:current, charge, ascended: false };

    const now = Date.now();
    const progress = refresh(reborn,now);
    if (accessLevel(progress.gear) >= enchantingLevel) await enableRunes(db, provider, now);
    await resetRunSteps(db, provider, now);
    await save(db, provider, progress);
    return { progress, charge: 0, ascended: true };
  });
}

export type CombatAction = Attack | 'autoCast';

export function attack(provider: string, expected: Progress, action: CombatAction, isActive = () => true) {
  return withLedgerTransaction(async (db) => {
    const current = await load(db, provider);
    const charge = await readAvailableCharge(db, provider);
    const unchanged = { progress: current, charge, hits: [], rolls: [], defeated: null, loot: null, damage: 0n, damageDealt: 0n, critical: false, supercrit: false };
    if (current.runNumber !== expected.runNumber || current.offlineSince !== undefined || !isActive()) return unchanged;
    if ((action === 'poison' || action === 'bleed' || action === 'bloodFrenzy' || typeof action === 'object') && (current.floorId !== expected.floorId || current.encounterId !== expected.encounterId)) return unchanged;

    const now = Date.now();
    const selected = action === 'autoCast' ? nextAutoCast(current, now) : action;
    if (selected === undefined) return unchanged;
    const move = resolveAttack(current, selected, charge, now, Math.random, action === 'autoCast');
    if (!move || (move.spend > 0 && !(await spendCharge(db, provider, move.spend)))) return unchanged;

    const first = strike(move.progress, move.damage, false, now);
    let extra;
    if (action === 'ultimate' && current.talents?.overflow && first.progress.hp && move.damage > first.damageDealt) {
      const rank = equippedBonuses(current.gear).effects.titan;
      const carry = roundRatio((move.damage-first.damageDealt) * BigInt(titanPercent(currentEncounter(first.progress).enemy.kind,rank) * eliteDamagePercent(first.progress,currentEncounter(first.progress).enemy.kind)),
        BigInt(titanPercent(currentEncounter(current).enemy.kind,rank) * eliteDamagePercent(current,currentEncounter(current).enemy.kind)));
      extra = strike(first.progress,carry,false,now);
    }
    const result = extra ? {
      rolls:[...(first.rolls ?? []), ...(extra.rolls ?? [])], progress:extra.progress, damageDealt:first.damageDealt+extra.damageDealt,
      defeated:extra.defeated && first.defeated ? {...extra.defeated,xp:first.defeated.xp+extra.defeated.xp} : first.defeated,
      loot: {
        fragments: addFragments(addFragments(emptyFragments(), first.loot?.fragments), extra.loot?.fragments),
        id: first.loot?.id ?? extra.loot?.id,
        scraps: (first.loot?.scraps ?? 0) + (extra.loot?.scraps ?? 0),
      },
    } : first;
    const progress = { ...advanceClearedDungeon(result.progress), combatSavedAt: Math.max(now, current.combatSavedAt ?? now) };
    await save(db, provider, progress);
    return { ...result, progress, charge: charge - move.spend, hits: move.hits, damage: move.damage, critical: move.critical, supercrit: move.supercrit };
  });
}

export function equipmentAction(provider: string, action: GearAction, id: string) {
  return update(provider, current => {
    const gear = changeGear(current.gear, action, id);
    if (gear === current.gear) return current;
    const next = { ...current, gear };
    if (!equippedBonuses(gear).effects.flurry) next.flurryStacks = 0;
    if (activeSet(current) !== activeSet(next)) {
      next.commanderTaps = 0;
      next.critStreak = 0;
      if (activeSet(next) === 'beastmaster') next.manualAt = Date.now();
    }
    next.rage = Math.min(next.rage, combatRageCapacity(next));
    return next;
  });
}

export function salvageEquipment(provider: string, selection: SalvageSelection) {
  return update(provider, current => {
    const gear = salvageSelected(current.gear, selection);
    return gear === current.gear ? current : { ...current, gear };
  });
}

export function selectPortrait(provider: string, portrait: Portrait) {
  return update(provider, p => portraits.includes(portrait) ? { ...p, gear: { ...p.gear, portrait } } : p);
}

export function convertEquipmentFragments(provider: string, tier: FragmentTier, count: number, revision: number) {
  return update(provider, p => {
    const gear = convertFragments(p.gear, tier, count, revision);
    return gear === p.gear ? p : { ...p, gear };
  });
}

export function toggleAutoSalvage(provider: string, option: 'duplicates' | Rarity) {
  return update(provider, current => {
    const settings = current.gear.autoSalvage ?? defaultAutoSalvage;
    const next = option === 'duplicates' ? { ...settings, duplicates: !settings.duplicates } : {
      ...settings, rarities: settings.rarities.includes(option) ? settings.rarities.filter(r => r !== option) : [...settings.rarities, option],
    };
    return { ...current, gear: { ...current.gear, autoSalvage: next } };
  });
}

export function craftEquipment(provider: string, target: CraftTarget, revision: number) {
  return withLedgerTransaction(async db => {
    const current = await load(db, provider);
    if (revision !== (current.gear.forgeRevision ?? 0)) return { progress: current, id: undefined, salvaged: undefined };
    const result = craft(current.gear, target);
    const progress = { ...current, gear: result.gear };
    if (result.gear !== current.gear) await save(db, provider, progress);
    return { progress, id: result.id, salvaged: result.salvaged, scraps: result.scraps, fragments: result.fragments };
  });
}

export function acknowledgeTutorial(provider: string, id: string) {
  return update(provider, p => p.tutorials.includes(id) ? p : { ...p, tutorials: [...p.tutorials, id] });
}

export function startPuzzle(provider: string, expectedSequence: number) {
  return withLedgerTransaction(async db => {
    const p = await load(db, provider);
    const gear = p.gear;
    if (accessLevel(gear) < enchantingLevel || gear.puzzle || gear.sequence !== expectedSequence) return p;
    await settleRuneCharge(db, provider, Date.now(), p.rhythmSince);
    if (!await spendCharge(db, runeWallet(provider), stepsPerAttempt)) return p;
    const id = gear.sequence + 1;
    const next = { ...p, gear: { ...gear, sequence: id, puzzle: { id, moves: puzzleMoves, board: newBoard(), earned: emptyDust() } } };
    await save(db, provider, next);
    return next;
  });
}
export function moveRune(provider: string, id: number, moves: number, a: number, b: number) {
  return update(provider, p => {
    const session = p.gear.puzzle;
    if (accessLevel(p.gear) < enchantingLevel || !session || session.id !== id || session.moves !== moves) return p;
    const puzzle = puzzleMove(session, a, b);
    if (puzzle === session) return p;
    const runes = { ...p.gear.runes };
    if (!puzzle.moves) for (const color of colors) runes[color] += puzzle.earned[color];
    const gear = { ...p.gear, runes, puzzle };
    if (!puzzle.moves) { const { puzzle: _completed, ...finished } = gear; return { ...p, gear: finished }; }
    return { ...p, gear };
  });
}
export function transmute(provider: string, from: Color, to: Color) {
  return update(provider, p => {
    const runes = { ...p.gear.runes };
    if (accessLevel(p.gear) < enchantingLevel || from === to || !colors.includes(from) || !colors.includes(to) || runes[from] < 4) return p;
    runes[from] -= 4;
    runes[to]++;
    return { ...p, gear: { ...p.gear, runes } };
  });
}
export function acknowledgeEquipment(provider: string, ids: string[]) {
  return update(provider, current => {
    const gear = markGearSeen(current.gear, ids);
    return gear === current.gear ? current : { ...current, gear };
  });
}

export function collectWisp(provider: string, run: number, wisp: Wisp, expires: number, isActive: () => boolean) {
  return withLedgerTransaction(async db => {
    const current = await load(db, provider);
    const now = Date.now();
    if (current.runNumber !== run || !current.hp || current.offlineSince !== undefined ||
        now >= expires || expires <= (current.lastWispExpiry ?? 0) || !isActive()) return { progress: current, earned: 0n, scraps: 0, xp: 0, aether: 0 };
    const progress = { ...catchWisp(current, wisp, now), lastWispExpiry: expires };
    await save(db, provider, progress);
    return {
      progress, earned: progress.essence - current.essence, scraps: progress.gear.scraps - current.gear.scraps,
      xp: progress.xp - current.xp, aether: progress.aether - current.aether,
    };
  });
}


export function learnTalent(provider:string, id:Talent, expected:number) {
  return update(provider,p=>{
    if ((p.talents?.[id]??0)!==expected || !canLearn(p,id)) return p;
    return {...p,talents:{...p.talents,[id]:expected+1},
      ...(id==='rhythm' && {rhythmSince:[...(p.rhythmSince??[]),Date.now()]})};
  });
}

export type ExpeditionAction = {type:'refresh'} | {type:'dispatch'; id:number; team:FamiliarId[]} |
  {type:'claim'; id:number} | {type:'allocate'; familiar:FamiliarId; key:Trait};
export function expeditionAction(provider:string,action:ExpeditionAction) {
  return withLedgerTransaction(async db=>{
    const current=await load(db,provider);
    const now=Date.now();
    const p=refresh(current,now);
    let next=p;
    if(action.type==='dispatch') next=dispatch(p,action.id,action.team,now);
    if(action.type==='allocate') next=allocate(p,action.familiar,action.key);
    if(action.type==='claim') {
      const job=p.expeditions?.jobs.find(j=>j.id===action.id);
      next=claim(p,action.id,now,upgradeCost(p));
      if(next!==p && job?.success && job.reward.kind==='shards') {
        await db.runAsync(`INSERT INTO credited_steps(provider,window_start,high_water) VALUES (?,-2,?)
          ON CONFLICT(provider,window_start) DO UPDATE SET high_water=high_water+excluded.high_water`,
          runeWallet(provider),job.reward.amount*stepsPerAttempt);
      }
    }
    if(next!==current) await save(db,provider,next);
    return {progress:next,units:await settleRuneCharge(db,provider,now,next.rhythmSince)};
  });
}
