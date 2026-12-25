import { ANOMALIES, SPECIES } from './content.js';

export function createScan(tree) {
  const uncertainty = Math.max(4, Math.round(tree.age * 0.08));
  const valueUncertainty = Math.max(3, Math.round(tree.value * 0.12));
  return {
    species: SPECIES[tree.species].name,
    age: tree.age,
    ageRange: [Math.max(1, tree.age - uncertainty), tree.age + uncertainty],
    value: tree.value,
    valueRange: [Math.max(1, tree.value - valueUncertainty), tree.value + valueUncertainty],
    sawLevel: SPECIES[tree.species].sawLevel,
    anomalyCount: tree.anomalies.length
  };
}

export function ringAtPoint(tree, point) {
  const radius = Math.hypot(point.x, point.y);
  if (radius > 1) return null;
  return Math.max(1, Math.min(tree.age, Math.ceil((1 - radius) * tree.age)));
}

export function anomalyAtPoint(tree, point, tolerance = 0.075) {
  let closest = null;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const anomaly of tree.anomalies) {
    const x = Math.cos(anomaly.angle) * anomaly.radius;
    const y = Math.sin(anomaly.angle) * anomaly.radius;
    const distance = Math.hypot(point.x - x, point.y - y);
    const threshold = tolerance + (ANOMALIES[anomaly.type].fine ? 0.015 : 0);
    if (distance < threshold && distance < closestDistance) {
      closest = anomaly;
      closestDistance = distance;
    }
  }
  return closest;
}

export function markAnomaly(tree, anomalyId) {
  const anomaly = tree.anomalies.find((item) => item.id === anomalyId);
  if (!anomaly || anomaly.marked) return null;
  anomaly.marked = true;
  tree.analyzed = true;
  return anomaly;
}

export function countingProgress(tree) {
  return Math.min(1, tree.ringsCounted / tree.age);
}

function loreFor(tree, anomaly) {
  const old = tree.age >= 250;
  if (anomaly.type === 'brand' && old) {
    return {
      era: 'kahlschlag',
      title: 'Die erste Ernte',
      text: 'Die Narbe ist älter als jede Siedlung in diesem Tal. Ihre deformierten Ringe passen zu Werkzeugspuren der verschwundenen Kultur. Der Planet wurde nicht nur von Stürmen kahl gezogen.'
    };
  }
  if (anomaly.type === 'brand') {
    return {
      era: 'katastrophen',
      title: 'Feuer im Jahresring',
      text: 'Ein kurzer, heißer Einschnitt unterbricht das Wachstum. Danach wurde das Holz dichter – der Baum hat überlebt, aber die Narbe nie vergessen.'
    };
  }
  if (anomaly.type === 'storm' && old) {
    return {
      era: 'stille',
      title: 'Die engen Jahre',
      text: 'Mehrere Ringe liegen eng übereinander. In dieser Stille war kaum Licht und kaum Wachstum; erst danach verbreitern sich die Jahresringe wieder.'
    };
  }
  if (anomaly.type === 'storm') {
    return {
      era: 'waldzeit',
      title: 'Ein Sturm wird lesbar',
      text: 'Das dunkle Band zeigt eine gebrochene Krone und eine langsame Erholung. Der Wald war schon vor der alten Kultur ein Ort von Störungen und Anpassung.'
    };
  }
  if (anomaly.type === 'frost') {
    return {
      era: 'katastrophen',
      title: 'Die Frostlinie',
      text: 'Eine helle Linie zieht sich durch mehrere Ringe. Zur gleichen Zeit reagierten Bäume in anderen Tälern mit ähnlichem Wachstum – ein planetweites Kälteereignis.'
    };
  }
  return {
    era: old ? 'rueckkehr' : 'waldzeit',
    title: old ? 'Sporen nach der Stille' : 'Pollen im Bernstein',
    text: old
      ? 'Die eingeschlossenen Sporen stammen aus einer späten, überraschend diversen Generation. Sie sind ein chemischer Beweis: Der Wald kehrte nicht als Kopie zurück, sondern als neues Zusammenspiel der Arten.'
      : 'Pollen und Harz sind in einer goldenen Tasche erhalten. Das Harz der Zeder konnte Klima und Blütenzeiten konservieren, bevor die alte Kultur den Wald veränderte.'
  };
}

export function createFind(tree, anomaly) {
  const lore = loreFor(tree, anomaly);
  return {
    id: anomaly.id,
    treeId: tree.id,
    species: tree.species,
    anomalyType: anomaly.type,
    age: tree.age,
    ...lore
  };
}

export function createContextFind(tree) {
  return {
    id: `${tree.id}-context`,
    treeId: tree.id,
    species: tree.species,
    anomalyType: 'chronicle',
    age: tree.age,
    era: 'du',
    title: 'Die zweite Ernte',
    text: 'Die Ringfolge ist vollständig gesichert. Du hast denselben Rohstoff wie die erste Kultur genutzt – aber dieses Mal blieb ihre Geschichte erhalten. Die Chronik erhält ihr letztes Kapitel: deine Entscheidung.'
  };
}
