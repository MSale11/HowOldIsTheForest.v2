import { describe, expect, it } from 'vitest';
import { anomalyAtPoint, createScan, markAnomaly, ringAtPoint } from '../src/domain/chronology.js';
import { calculateDelivery, createCargo } from '../src/domain/economy.js';
import { generateForest } from '../src/domain/forest.js';

function readWholeTree(tree) {
  for (const anomaly of tree.anomalies) markAnomaly(tree, anomaly.id);
  tree.ringsCounted = tree.age;
  return tree;
}

describe('forest generation', () => {
  it('is deterministic and contains all prototype species', () => {
    const first = generateForest('test-seed');
    const second = generateForest('test-seed');
    expect(first).toEqual(second);
    expect(new Set(first.map((tree) => tree.species))).toEqual(new Set(['pioneer', 'oak', 'cedar', 'mammoth']));
    expect(first.length).toBeGreaterThan(45);
  });

  it('places old anomaly-rich exemplars near the starter clearing', () => {
    const forest = generateForest();
    expect(forest.find((tree) => tree.id === 'tree-3').anomalies.map((item) => item.type)).toEqual(['brand', 'storm', 'frost']);
    expect(forest.find((tree) => tree.id === 'tree-5').anomalies.some((item) => item.type === 'amber')).toBe(true);
    expect(forest.filter((tree) => tree.species === 'mammoth').every((tree) => tree.age >= 450)).toBe(true);
    expect(forest.every((tree) => !tree.anomaliesRevealed)).toBe(true);
  });
});

describe('ring analysis', () => {
  it('reports uncertain age and value ranges', () => {
    const tree = generateForest().find((item) => item.id === 'tree-1');
    const scan = createScan(tree);
    expect(scan.ageRange[0]).toBeLessThan(tree.age);
    expect(scan.ageRange[1]).toBeGreaterThan(tree.age);
    expect(scan.valueRange[0]).toBeLessThan(tree.value);
  });

  it('counts from the bark towards the oldest central ring', () => {
    const tree = generateForest().find((item) => item.id === 'tree-1');
    expect(ringAtPoint(tree, { x: 1, y: 0 })).toBe(1);
    expect(ringAtPoint(tree, { x: 0, y: 0 })).toBe(tree.age);
    expect(ringAtPoint(tree, { x: 1.2, y: 0 })).toBeNull();
  });

  it('marks an anomaly only once', () => {
    const tree = generateForest().find((item) => item.id === 'tree-3');
    const anomaly = tree.anomalies[0];
    const point = { x: Math.cos(anomaly.angle) * anomaly.radius, y: Math.sin(anomaly.angle) * anomaly.radius };
    expect(anomalyAtPoint(tree, point)?.id).toBe(anomaly.id);
    expect(markAnomaly(tree, anomaly.id)?.marked).toBe(true);
    expect(markAnomaly(tree, anomaly.id)).toBeNull();
  });
});

describe('risk and yield', () => {
  it('preserves fine anomalies and ring context in a fully read block', () => {
    const tree = readWholeTree(generateForest().find((item) => item.id === 'tree-5'));
    const result = calculateDelivery(createCargo(tree, 'block'));
    expect(result.lostAnomalies).toEqual([]);
    expect(result.context).toBe(true);
    expect(result.finds.some((find) => find.era === 'rueckkehr')).toBe(true);
    expect(result.finds.some((find) => find.era === 'du')).toBe(true);
  });

  it('destroys fine anomalies when chopping but keeps coarse finds', () => {
    const cedar = readWholeTree(generateForest().find((item) => item.id === 'tree-5'));
    const cedarResult = calculateDelivery(createCargo(cedar, 'chopped'));
    expect(cedarResult.lostAnomalies).toContain('amber');
    expect(cedarResult.survivingAnomalies).toContain('storm');
    expect(cedarResult.context).toBe(false);

    const pioneer = readWholeTree(generateForest().find((item) => item.id === 'tree-3'));
    const pioneerResult = calculateDelivery(createCargo(pioneer, 'chopped'));
    expect(pioneerResult.lostAnomalies).toEqual([]);
    expect(pioneerResult.finds).toHaveLength(3);
    expect(pioneerResult.context).toBe(false);
  });

  it('damages fine anomalies after a rough transport', () => {
    const tree = readWholeTree(generateForest().find((item) => item.id === 'tree-5'));
    tree.condition = 20;
    const result = calculateDelivery(createCargo(tree, 'block'));
    expect(result.transportDamaged).toBe(true);
    expect(result.lostAnomalies).toContain('amber');
    expect(result.context).toBe(false);
  });

  it('does not turn unmarked anomalies into finds', () => {
    const tree = generateForest().find((item) => item.id === 'tree-3');
    tree.ringsCounted = tree.age;
    const result = calculateDelivery(createCargo(tree, 'block'));
    expect(result.finds).toEqual([]);
    expect(result.unmarkedCount).toBe(3);
  });
});
