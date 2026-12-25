import { ANOMALIES, SPECIES } from './content.js';
import { createContextFind, createFind } from './chronology.js';

export function createCargo(tree, decision) {
  if (!['block', 'chopped'].includes(decision)) throw new Error('Unknown cargo decision');
  return {
    id: tree.id,
    treeId: tree.id,
    species: tree.species,
    age: tree.age,
    value: tree.value,
    mass: SPECIES[tree.species].mass * (0.75 + tree.age / SPECIES[tree.species].ageRange[1] * 0.5) * (decision === 'chopped' ? 0.55 : 1),
    decision,
    condition: tree.condition,
    ringsCounted: tree.ringsCounted,
    totalRings: tree.age,
    anomalies: tree.anomalies.map((anomaly) => ({ ...anomaly }))
  };
}

export function calculateDelivery(cargo) {
  const species = SPECIES[cargo.species];
  const marked = cargo.anomalies.filter((anomaly) => anomaly.marked);
  const transportDamaged = cargo.condition < 40;
  const surviving = marked.filter((anomaly) => {
    if (!ANOMALIES[anomaly.type].fine) return true;
    return cargo.decision === 'block' && !transportDamaged;
  });
  const lost = marked.filter((anomaly) => !surviving.includes(anomaly));
  const conditionMultiplier = 0.65 + Math.max(0, cargo.condition) / 100 * 0.35;
  const decisionMultiplier = cargo.decision === 'chopped' ? 1.35 : 1;
  const credits = Math.max(1, Math.round(cargo.value * conditionMultiplier * decisionMultiplier));
  const xp = Math.max(1, Math.round(species.xp * (0.8 + cargo.age / species.ageRange[1] * 0.45) * (cargo.decision === 'chopped' ? 1.1 : 1)));
  const finds = surviving.map((anomaly) => createFind(cargo, anomaly));
  const fullyCounted = cargo.ringsCounted >= Math.ceil(cargo.totalRings * 0.85);
  const context = cargo.decision === 'block' && fullyCounted && marked.length > 0 && lost.length === 0;
  if (context) finds.push(createContextFind(cargo));
  return {
    credits,
    xp,
    finds,
    context,
    survivingAnomalies: surviving.map((anomaly) => anomaly.type),
    lostAnomalies: lost.map((anomaly) => anomaly.type),
    unmarkedCount: cargo.anomalies.length - marked.length,
    transportDamaged
  };
}
