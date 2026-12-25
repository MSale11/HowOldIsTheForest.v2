import { describe, expect, it } from 'vitest';
import { markAnomaly } from '../src/domain/chronology.js';
import { createCargo } from '../src/domain/economy.js';
import { generateForest } from '../src/domain/forest.js';
import { addCargoToCapsule, createInitialState, getLevel, launchCapsule, purchaseUnlock } from '../src/domain/state.js';

function cargoFromTree(id, decision = 'block') {
  const tree = generateForest().find((item) => item.id === id);
  for (const anomaly of tree.anomalies) markAnomaly(tree, anomaly.id);
  tree.ringsCounted = tree.age;
  return createCargo(tree, decision);
}

describe('capsule economy', () => {
  it('pays credits and botanik only when the capsule launches', () => {
    const state = createInitialState();
    const startingCredits = state.credits;
    expect(addCargoToCapsule(state, cargoFromTree('tree-1')).ok).toBe(true);
    expect(state.credits).toBe(startingCredits);
    const result = launchCapsule(state);
    expect(result.ok).toBe(true);
    expect(result.cargoCount).toBe(1);
    expect(state.credits).toBeGreaterThan(startingCredits);
    expect(state.botanik).toBeGreaterThan(0);
    expect(state.capsule).toHaveLength(0);
    expect(state.delivered).toBe(1);
  });

  it('adds secured finds to the chronology and respects capacity', () => {
    const state = createInitialState();
    state.capsuleCapacity = 1;
    state.autoLaunch = true;
    const added = addCargoToCapsule(state, cargoFromTree('tree-3'));
    expect(added.autoLaunch).toBe(true);
    expect(addCargoToCapsule(state, cargoFromTree('tree-1')).ok).toBe(false);
    const launched = launchCapsule(state);
    expect(launched.finds.length).toBeGreaterThan(0);
    expect(state.finds).toEqual(launched.finds);
    expect(state.chronology).toBe(launched.finds.length);
  });

  it('rejects an empty launch', () => {
    expect(launchCapsule(createInitialState()).ok).toBe(false);
  });
});

describe('prototype progression', () => {
  it('derives levels from botanik thresholds', () => {
    expect(getLevel(0)).toBe(1);
    expect(getLevel(15)).toBe(2);
    expect(getLevel(40)).toBe(3);
    expect(getLevel(80)).toBe(4);
  });

  it('enforces level and credit requirements for unlocks', () => {
    const state = createInitialState();
    expect(purchaseUnlock(state, 'ringCounter').ok).toBe(false);
    state.botanik = 15;
    expect(purchaseUnlock(state, 'ringCounter').ok).toBe(true);
    expect(state.ringCounter).toBe(true);
    expect(state.credits).toBe(20);
    expect(purchaseUnlock(state, 'ringCounter').ok).toBe(false);
  });

  it('unlocks saw tier two and the cable kit', () => {
    const state = createInitialState();
    state.botanik = 100;
    state.credits = 500;
    expect(purchaseUnlock(state, 'saw2').ok).toBe(true);
    expect(purchaseUnlock(state, 'cableKit').ok).toBe(true);
    expect(state.sawLevel).toBe(2);
    expect(state.cableKit).toBe(true);
  });
});
