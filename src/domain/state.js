import { LEVEL_THRESHOLDS, UNLOCKS } from './content.js';
import { calculateDelivery } from './economy.js';

export function createInitialState() {
  return {
    credits: 70,
    botanik: 0,
    chronology: 0,
    sawLevel: 1,
    ringCounter: false,
    cableKit: false,
    capsule: [],
    capsuleCapacity: 6,
    autoLaunch: false,
    autoCamera: true,
    finds: [],
    delivered: 0,
    launchCount: 0,
    totalEarned: 0,
    speciesDelivered: {},
    muted: false
  };
}

export function getLevel(botanik) {
  let level = 1;
  for (let index = 1; index < LEVEL_THRESHOLDS.length; index += 1) {
    if (botanik >= LEVEL_THRESHOLDS[index]) level = index + 1;
  }
  return level;
}

export function getLevelProgress(botanik) {
  const level = getLevel(botanik);
  const current = LEVEL_THRESHOLDS[level - 1] ?? 0;
  const next = LEVEL_THRESHOLDS[level] ?? null;
  return {
    level,
    current,
    next,
    ratio: next === null ? 1 : Math.min(1, (botanik - current) / (next - current))
  };
}

export function addCargoToCapsule(state, cargo) {
  if (state.capsule.length >= state.capsuleCapacity) {
    return { ok: false, reason: 'Die Kapsel ist voll. Starte sie im Terminal.' };
  }
  state.capsule.push(cargo);
  return { ok: true, autoLaunch: state.autoLaunch && state.capsule.length >= state.capsuleCapacity };
}

export function launchCapsule(state) {
  if (state.capsule.length === 0) return { ok: false, reason: 'Die Kapsel ist noch leer.' };
  const results = state.capsule.map(calculateDelivery);
  const summary = results.reduce((total, result) => {
    total.credits += result.credits;
    total.xp += result.xp;
    total.finds.push(...result.finds);
    total.lostAnomalies.push(...result.lostAnomalies);
    if (result.context) total.contextBlocks += 1;
    return total;
  }, { credits: 0, xp: 0, finds: [], lostAnomalies: [], contextBlocks: 0 });

  for (const cargo of state.capsule) {
    state.speciesDelivered[cargo.species] = (state.speciesDelivered[cargo.species] ?? 0) + 1;
  }
  state.credits += summary.credits;
  state.botanik += summary.xp;
  state.chronology += summary.finds.length;
  state.finds.push(...summary.finds);
  state.delivered += state.capsule.length;
  state.launchCount += 1;
  state.totalEarned += summary.credits;
  summary.cargoCount = state.capsule.length;
  state.capsule = [];
  return { ok: true, ...summary };
}

export function purchaseUnlock(state, unlockId) {
  const unlock = UNLOCKS[unlockId];
  if (!unlock) return { ok: false, reason: 'Unbekannte Freischaltung.' };
  if (unlockId === 'ringCounter' && state.ringCounter) return { ok: false, reason: 'Bereits freigeschaltet.' };
  if (unlockId === 'saw2' && state.sawLevel >= 2) return { ok: false, reason: 'Bereits freigeschaltet.' };
  if (unlockId === 'cableKit' && state.cableKit) return { ok: false, reason: 'Bereits freigeschaltet.' };
  if (getLevel(state.botanik) < unlock.level) {
    return { ok: false, reason: `Botanik Stufe ${unlock.level} wird benötigt.` };
  }
  if (state.credits < unlock.cost) {
    return { ok: false, reason: `${unlock.cost - state.credits} Credits fehlen noch.` };
  }
  state.credits -= unlock.cost;
  if (unlockId === 'ringCounter') state.ringCounter = true;
  if (unlockId === 'saw2') state.sawLevel = 2;
  if (unlockId === 'cableKit') state.cableKit = true;
  return { ok: true, unlock };
}
