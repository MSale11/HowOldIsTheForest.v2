export const SPECIES = {
  pioneer: {
    id: 'pioneer',
    name: 'Pioneer-Fichte',
    sawLevel: 1,
    baseValue: 22,
    xp: 10,
    mass: 1,
    ageRange: [25, 180],
    trunkColor: 0x76503a,
    leafColor: 0x4f8a5b,
    accentColor: 0xa9d68e,
    description: 'Schlank, wachstumsfreudig und ideal für die erste Rutsche.'
  },
  oak: {
    id: 'oak',
    name: 'Eisen-Eiche',
    sawLevel: 2,
    baseValue: 40,
    xp: 16,
    mass: 2.2,
    ageRange: [90, 420],
    trunkColor: 0x5c4636,
    leafColor: 0x315f46,
    accentColor: 0x89a96b,
    description: 'Dichtes Holz mit dunklen Sturm-Bändern.'
  },
  cedar: {
    id: 'cedar',
    name: 'Harz-Zeder',
    sawLevel: 2,
    baseValue: 48,
    xp: 18,
    mass: 1.8,
    ageRange: [70, 360],
    trunkColor: 0x8a4f35,
    leafColor: 0x527a52,
    accentColor: 0xe0a34f,
    description: 'Harzglänzend; ihre Bernstein-Taschen sind hackelempfindlich.'
  },
  mammoth: {
    id: 'mammoth',
    name: 'Chrono-Mammut',
    sawLevel: 3,
    baseValue: 105,
    xp: 35,
    mass: 5,
    ageRange: [450, 950],
    trunkColor: 0x55443a,
    leafColor: 0x294c3d,
    accentColor: 0xc3a56b,
    description: 'Ein sichtbarer Chronik-Riese. Säge Stufe 3 wird benötigt.'
  }
};

export const ANOMALIES = {
  brand: {
    id: 'brand',
    name: 'Brandnarbe',
    fine: false,
    color: '#241d1a',
    description: 'Grob und häckselfest; die ringliche Umgebung verliert beim Zerteilen ihren Kontext.'
  },
  storm: {
    id: 'storm',
    name: 'Sturm-Band',
    fine: false,
    color: '#4a3b32',
    description: 'Ein grobes, dunkles Band. Als Block bleibt seine Position lesbar.'
  },
  frost: {
    id: 'frost',
    name: 'Frostlinie',
    fine: false,
    color: '#a9d9df',
    description: 'Eine helle, grobe Linie aus einer kalten Katastrophenzeit.'
  },
  amber: {
    id: 'amber',
    name: 'Bernstein-Tasche',
    fine: true,
    color: '#f2b84b',
    description: 'Fein und häckelempfindlich: Beim Zerteilen oder bei schweren Transportschäden geht der Fund verloren.'
  }
};

export const TIMELINE = [
  { id: 'waldzeit', name: 'Waldzeit', hint: 'Pollen und Sturm-Bänder erzählen vom ersten Wald.' },
  { id: 'kahlschlag', name: 'Kahlschlag', hint: 'Alte Brandnarben tragen die Spur der ersten Kultur.' },
  { id: 'katastrophen', name: 'Katastrophen', hint: 'Frost- und Brandspuren fehlen noch.' },
  { id: 'stille', name: 'Stille', hint: 'Enge Sturm-Ringe berichten von den Jahren danach.' },
  { id: 'rueckkehr', name: 'Rückkehr', hint: 'Uralte Bernstein-Taschen bewahren neue Sporen.' },
  { id: 'du', name: 'Du', hint: 'Sichere eine vollständig gelesene Ringfolge als Block.' }
];

export const UNLOCKS = {
  ringCounter: {
    id: 'ringCounter',
    name: 'Ring-Zähler',
    cost: 50,
    level: 2,
    description: 'Scan-Stufe 2: Ringe automatisch zählen und Anomalien am Querschnitt markieren.'
  },
  saw2: {
    id: 'saw2',
    name: 'Säge Stufe 2',
    cost: 120,
    level: 3,
    description: 'Eisen-Eichen und Harz-Zedern können gefällt werden.'
  },
  cableKit: {
    id: 'cableKit',
    name: 'Seilbahn-Kit',
    cost: 90,
    level: 4,
    description: 'Bau von Seilbahn-Segmenten über Schluchten und steiles Gelände.'
  }
};

export const LEVEL_THRESHOLDS = [0, 15, 40, 80, 130, 200, 300];

export const BUILD_COSTS = {
  chute: 12,
  cable: 35,
  terrain: 5
};
