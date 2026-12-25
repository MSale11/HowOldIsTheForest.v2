import { ANOMALIES, SPECIES } from './content.js';
import { createRng, randomRange } from './rng.js';

const SPECIES_POOLS = {
  pioneer: ['storm', 'frost', 'brand'],
  oak: ['brand', 'storm', 'frost'],
  cedar: ['amber', 'frost', 'storm'],
  mammoth: ['brand', 'frost', 'amber', 'storm']
};

function anomalyCount(age, rng) {
  if (age >= 500) return 3 + Math.floor(rng() * 2);
  if (age >= 250) return 2 + Math.floor(rng() * 2);
  if (age >= 100) return rng() > 0.35 ? 1 + Math.floor(rng() * 2) : 0;
  return rng() > 0.78 ? 1 : 0;
}

function makeAnomalies(treeId, species, age, rng, forcedTypes) {
  const pool = [...SPECIES_POOLS[species]];
  const count = forcedTypes?.length ?? anomalyCount(age, rng);
  const types = forcedTypes ?? Array.from({ length: count }, () => {
    const index = Math.floor(rng() * pool.length);
    return pool.splice(index, 1)[0];
  });
  return [...new Set(types)].filter((type) => type && SPECIES_POOLS[species].includes(type)).map((type, index) => ({
    id: `${treeId}-anomaly-${index}`,
    type,
    radius: randomRange(rng, 0.2, 0.86),
    angle: randomRange(rng, 0, Math.PI * 2),
    marked: false,
    fine: ANOMALIES[type].fine
  }));
}

function makeTree(id, species, x, z, age, rng, forcedTypes) {
  const definition = SPECIES[species];
  const ageFactor = age / definition.ageRange[1];
  const radius = (species === 'mammoth' ? 1.5 : species === 'oak' ? 0.65 : 0.42) * (0.72 + ageFactor * 0.75);
  const height = (species === 'mammoth' ? 20 : species === 'oak' ? 10 : 12) * (0.72 + ageFactor * 0.55);
  const value = Math.round(definition.baseValue * (0.72 + ageFactor * 0.72) * randomRange(rng, 0.9, 1.12));
  return {
    id,
    species,
    x,
    z,
    age: Math.round(age),
    radius,
    height,
    value,
    anomalies: makeAnomalies(id, species, age, rng, forcedTypes),
    anomaliesRevealed: false,
    status: 'standing',
    scanned: false,
    analyzed: false,
    ringsCounted: 0,
    decision: null,
    condition: 100,
    cargo: null,
    delivered: false
  };
}

export function generateForest(seed = 'how-old-is-the-forest-v1') {
  const rng = createRng(seed);
  const trees = [];
  const add = (species, x, z, age, forcedTypes) => {
    const tree = makeTree(`tree-${trees.length + 1}`, species, x, z, age, rng, forcedTypes);
    trees.push(tree);
    return tree;
  };

  add('pioneer', 7, 8, 42);
  add('pioneer', -7, 5, 68, ['storm']);
  add('pioneer', 4, -15, 360, ['brand', 'storm', 'frost']);
  add('oak', -11, -5, 260, ['brand', 'storm']);
  add('cedar', 13, -17, 320, ['amber', 'storm']);
  add('cedar', -15, 13, 145, ['amber']);
  add('mammoth', -30, -36, 880, ['brand', 'frost', 'amber', 'storm']);
  add('mammoth', 34, -42, 620, ['brand', 'frost', 'amber']);

  const counts = { pioneer: 25, oak: 16, cedar: 14, mammoth: 3 };
  for (const [species, count] of Object.entries(counts)) {
    for (let index = 0; index < count; index += 1) {
      let x = 0;
      let z = 0;
      let valid = false;
      for (let attempt = 0; attempt < 80 && !valid; attempt += 1) {
        x = randomRange(rng, -76, 76);
        z = randomRange(rng, -76, 76);
        const clearing = Math.hypot(x, z) < 15;
        const spacing = species === 'mammoth' ? 10 : 4.5;
        const crowded = trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < spacing);
        valid = !clearing && !crowded;
      }
      if (!valid) continue;
      const range = SPECIES[species].ageRange;
      const old = rng() > 0.86;
      const age = old ? randomRange(rng, range[1] * 1.25, range[1] * 1.8) : randomRange(rng, range[0], range[1]);
      add(species, x, z, age);
    }
  }
  return trees;
}
