import { ANOMALIES, SPECIES, TIMELINE, UNLOCKS } from '../domain/content.js';
import { calculateDelivery, createCargo } from '../domain/economy.js';
import { getLevel, getLevelProgress } from '../domain/state.js';
import { ASSET_ANOMALIES, ASSET_SPECIES } from './assets.js';

export class GameUI {
  constructor() {
    this.elements = new Map();
    this.momentTimer = null;
    this.activeTab = 'overview';
 }

  el(id) {
    if (!this.elements.has(id)) this.elements.set(id, document.getElementById(id));
    return this.elements.get(id);
  }

  bind(game) {
    this.el('start-button').addEventListener('click', () => game.start());
    this.el('resume-button').addEventListener('click', () => game.resume());
    this.el('audio-button').addEventListener('click', () => game.toggleAudio());
    this.el('help-button').addEventListener('click', () => game.openHelp());
    this.el('help-close').addEventListener('click', () => game.closeHelp());
    this.el('help-resume').addEventListener('click', () => game.closeHelp());
    this.el('analysis-close').addEventListener('click', () => game.exitAnalysis());
    this.el('chop-button').addEventListener('click', () => game.chooseDecision('chopped'));
    this.el('block-button').addEventListener('click', () => game.chooseDecision('block'));
    this.el('decision-cancel').addEventListener('click', () => game.closeDecision(true));
    this.el('terminal-close').addEventListener('click', () => game.closeTerminal());
    this.el('launch-button').addEventListener('click', () => game.launchCapsule());
    this.el('auto-launch').addEventListener('change', (event) => {
      game.state.autoLaunch = event.target.checked;
      game.ui.updateState(game.state);
    });
    this.el('auto-camera').addEventListener('change', (event) => {
      game.state.autoCamera = event.target.checked;
    });
    this.el('terminal-audio').addEventListener('change', (event) => game.setMuted(!event.target.checked));
    for (const button of document.querySelectorAll('[data-tab]')) {
      button.addEventListener('click', () => this.switchTab(button.dataset.tab));
    }
    for (const button of document.querySelectorAll('[data-build]')) {
      button.addEventListener('click', () => game.selectBuild(button.dataset.build));
    }
    for (const button of document.querySelectorAll('[data-terrain]')) {
      button.addEventListener('click', () => game.selectTerrain(button.dataset.terrain));
    }
    this.el('unlock-list').addEventListener('click', (event) => {
      const button = event.target.closest('[data-unlock]');
      if (button && !button.disabled) game.buyUnlock(button.dataset.unlock);
    });
  }

  showGame() {
    this.el('start-screen').classList.add('hidden');
    this.el('pause-screen').classList.add('hidden');
    for (const id of ['hud', 'objective', 'tool-belt', 'crosshair']) this.el(id).classList.remove('hidden');
  }

  showPause(show) {
    this.el('pause-screen').classList.toggle('hidden', !show);
  }

  setTool(tool, state) {
    this.activeTool = tool;
    for (const slot of document.querySelectorAll('[data-tool]')) slot.classList.toggle('active', slot.dataset.tool === tool);
    this.el('saw-level').textContent = `St. ${state.sawLevel}`;
  }

  updateState(state) {
    const progress = getLevelProgress(state.botanik);
    this.el('credits').textContent = Math.floor(state.credits).toString();
    this.el('botanik').textContent = `${state.botanik} XP`;
    this.el('level').textContent = `STUFE ${progress.level}`;
    this.el('chronology').textContent = `${state.chronology} ${state.chronology === 1 ? 'Fund' : 'Funde'}`;
    this.el('capsule-count').textContent = `${state.capsule.length} / ${state.capsuleCapacity}`;
    this.el('level-progress').style.width = `${progress.ratio * 100}%`;
    this.el('level-label').textContent = progress.next === null ? 'Höchste Prototyp-Stufe erreicht' : `${Math.max(0, progress.next - state.botanik)} XP bis zu Botanik Stufe ${progress.level + 1}`;
    this.el('audio-button').textContent = state.muted ? '×' : '♪';
    this.el('auto-launch').checked = state.autoLaunch;
    this.el('auto-camera').checked = state.autoCamera;
    this.el('terminal-audio').checked = !state.muted;
    this.setTool(this.activeTool ?? 'scanner', state);
    if (!this.el('terminal').classList.contains('hidden')) this.renderTerminal(state);
  }

  setObjective(objective) {
    this.el('objective-step').textContent = objective.step;
    this.el('objective-title').textContent = objective.title;
    this.el('objective-text').textContent = objective.text;
  }

  setPrompt(key, text, target = false) {
    const prompt = this.el('interaction-prompt');
    if (!text) {
      prompt.classList.add('hidden');
      this.el('crosshair').classList.remove('target');
      return;
    }
    prompt.classList.remove('hidden');
    this.el('prompt-key').textContent = key;
    this.el('prompt-text').textContent = text;
    this.el('crosshair').classList.toggle('target', target);
  }

  setModeLabel(text) {
    const label = this.el('mode-label');
    label.textContent = text;
    label.classList.toggle('hidden', !text);
  }

  showScan(tree, scan, distance, state) {
    const definition = SPECIES[tree.species];
    this.el('scan-card').classList.remove('hidden');
    this.el('scan-distance').textContent = `${Math.round(distance)} M`;
    this.el('scan-name').textContent = definition.name;
    this.el('scan-description').textContent = definition.description;
    this.el('scan-age').textContent = `${scan.ageRange[0]}–${scan.ageRange[1]} Jahre`;
    this.el('scan-value').textContent = `${scan.valueRange[0]}–${scan.valueRange[1]} ◆`;
    this.el('scan-saw').textContent = `Stufe ${scan.sawLevel}`;
    this.el('scan-saw').style.color = state.sawLevel >= scan.sawLevel ? 'var(--mint)' : 'var(--danger)';
    let note = '';
    if (tree.status === 'standing' && state.sawLevel < scan.sawLevel) {
      note = tree.species === 'mammoth' ? 'Chrono-Mammut: Säge Stufe 3 ist im Prototyp noch nicht freigeschaltet. Der Scan ist ein Lore-Anriss.' : `Für diesen Stamm brauchst du Säge Stufe ${scan.sawLevel}.`;
    } else if (tree.status === 'felled' && state.ringCounter) {
      const marked = tree.anomalies.filter((anomaly) => anomaly.marked).length;
      note = `LMB oder RMB: Ring-Analyse · ${marked} ${marked === 1 ? 'Anomalie' : 'Anomalien'} markiert.`;
    } else if (tree.status === 'felled') {
      note = 'Grober Scan abgeschlossen. Der Ring-Zähler im Terminal schaltet Anomalien und den Auto-Zähler frei.';
    } else {
      note = 'Mit der Säge nah herantreten und LMB drücken. Die Fallrichtung zeigt vom Spieler weg.';
    }
    this.el('scan-anomaly-note').textContent = note;
  }

  hideScan() {
    this.el('scan-card').classList.add('hidden');
  }

  showMinigame(felling, tree) {
    this.el('minigame').classList.remove('hidden');
    this.el('felling-tree-name').textContent = SPECIES[tree.species].name;
    this.el('tool-belt').classList.add('hidden');
    this.updateMinigame(felling);
  }

  updateMinigame(felling) {
    this.el('saw-marker').style.left = `${felling.position * 100}%`;
    this.el('saw-zone').style.left = `${felling.zoneStart * 100}%`;
    this.el('saw-zone').style.width = `${felling.zoneWidth * 100}%`;
    this.el('saw-hits').textContent = `${felling.hits} / ${felling.needed} saubere Schnitte`;
    this.el('saw-feedback').textContent = felling.feedback;
    this.el('saw-feedback').className = felling.feedbackType;
  }

  hideMinigame() {
    this.el('minigame').classList.add('hidden');
    this.el('tool-belt').classList.remove('hidden');
  }

  showAnalysis(tree) {
    this.hideScan();
    this.setPrompt('', '');
    this.el('toast-stack').replaceChildren();
    clearTimeout(this.momentTimer);
    this.el('moment-banner').classList.add('hidden');
    for (const id of ['objective', 'tool-belt', 'crosshair']) this.el(id).classList.add('hidden');
    this.el('analysis-hud').classList.remove('hidden');
    this.el('world-cursor').classList.remove('hidden');
    this.el('analysis-title').textContent = `${SPECIES[tree.species].name} · ${tree.age} Ringe`;
    this.el('ring-total').textContent = tree.age;
    this.moveCursor(window.innerWidth / 2, window.innerHeight / 2, null);
    this.updateAnalysis(tree, null);
  }

  updateAnalysis(tree, anomaly) {
    const progress = Math.min(1, tree.ringsCounted / tree.age);
    this.el('ring-count').textContent = tree.ringsCounted;
    this.el('ring-progress').style.width = `${progress * 100}%`;
    this.el('ring-hint').textContent = progress >= 0.85
      ? 'Genug Ringe für den Kontextbonus gelesen. Markiere jetzt die sichtbaren Anomalien.'
      : 'Fahre mit der Maus von der Rinde zur Mitte. Der Zähler folgt den Ringen.';
    const prompt = this.el('anomaly-prompt');
    if (!anomaly) {
      prompt.classList.add('hidden');
      return;
    }
    const definition = ANOMALIES[anomaly.type];
    prompt.classList.remove('hidden');
    const preview = this.el('anomaly-preview');
    preview.src = `/textures/ring_${ASSET_SPECIES[tree.species]}_${ASSET_ANOMALIES[anomaly.type]}.png`;
    preview.alt = `${definition.name} an ${SPECIES[tree.species].name}`;
    this.el('anomaly-swatch').style.background = definition.color;
    this.el('anomaly-name').textContent = `${definition.name}${anomaly.marked ? ' · markiert' : ''}`;
    this.el('anomaly-description').textContent = anomaly.marked ? 'Diese Spur ist für die Kapselauswertung vorgemerkt.' : definition.description;
    prompt.querySelector('kbd').textContent = anomaly.marked ? '✓' : 'LMB';
  }

  moveCursor(x, y, anomaly) {
    const cursor = this.el('world-cursor');
    cursor.style.left = `${x}px`;
    cursor.style.top = `${y}px`;
    cursor.classList.toggle('anomaly', Boolean(anomaly));
  }

  hideAnalysis() {
    this.el('analysis-hud').classList.add('hidden');
    this.el('world-cursor').classList.add('hidden');
    for (const id of ['objective', 'tool-belt', 'crosshair']) this.el(id).classList.remove('hidden');
  }

  showDecision(tree) {
    const chopped = calculateDelivery(createCargo(tree, 'chopped'));
    const block = calculateDelivery(createCargo(tree, 'block'));
    const marked = tree.anomalies.filter((anomaly) => anomaly.marked);
    const fine = marked.filter((anomaly) => ANOMALIES[anomaly.type].fine);
    const coarse = marked.filter((anomaly) => !ANOMALIES[anomaly.type].fine);
    const unmarked = tree.anomalies.length - marked.length;
    this.el('decision-tree-name').textContent = `${SPECIES[tree.species].name} · ${tree.age} Jahre`;
    this.el('decision-intro').textContent = marked.length > 0 ? `${marked.length} Anomalien sind vorgemerkt. Gesichert sind sie erst nach der Kapselauswertung.` : 'Du hast noch keine Anomalien markiert. Ein Grobscan zeigt nur Holz und Geldwert.';
    const chopItems = [
      `${chopped.credits} Credits bei der Auszahlung · besserer Hackgut-Preis`,
      fine.length > 0 ? `${fine.length} feine ${fine.length === 1 ? 'Anomalie geht' : 'Anomalien gehen'} beim Hacken verloren` : 'Keine feine Anomalie ist derzeit vorgemerkt',
      coarse.length > 0 ? `${coarse.length} grobe Funde überleben, aber ohne Ringkontext` : 'Grob-Funde überleben das Hacken grundsätzlich',
      unmarked > 0 ? `${unmarked} nicht markierte ${unmarked === 1 ? 'Spur liefert' : 'Spuren liefern'} keine Chronik` : 'Alle sichtbaren Spuren sind vorgemerkt'
    ];
    const fullyCounted = tree.ringsCounted >= Math.ceil(tree.age * 0.85);
    const blockItems = [
      `${block.credits} Credits · höhere Masse beim Schleppen`,
      marked.length > 0 ? `${marked.length} vorgemerkte Funde bleiben bei schonendem Transport erhalten` : 'Ohne Markierungen bleibt der Block vor allem ein Werttransport',
      fullyCounted && marked.length > 0 ? 'Ringfolge zu 85 % gelesen: +1 Chronik-Kontext' : `Für den Kontextbonus fehlen noch ${Math.max(0, Math.ceil(tree.age * 0.85) - tree.ringsCounted)} gelesene Ringe`,
      tree.condition < 40 ? 'Transport beschädigt: feine Funde sind trotz Block gefährdet' : 'Feine Funde überleben Block und schonenden Transport'
    ];
    this.fillList('chop-consequences', chopItems);
    this.fillList('block-consequences', blockItems);
    this.el('decision-screen').classList.remove('hidden');
  }

  fillList(id, items) {
    const list = this.el(id);
    list.replaceChildren();
    for (const item of items) {
      const element = document.createElement('li');
      element.textContent = item;
      list.append(element);
    }
  }

  hideDecision() {
    this.el('decision-screen').classList.add('hidden');
  }

  showBuild(type, state) {
    this.el('tool-belt').classList.add('hidden');
    this.el('terrain-bar').classList.add('hidden');
    this.el('build-bar').classList.remove('hidden');
    this.selectBuildOption(type);
    const cableButton = this.el('cable-build-option');
    cableButton.disabled = !state.cableKit;
    cableButton.querySelector('small').textContent = state.cableKit ? '35 ◆ · über Schluchten' : '35 ◆ · im Terminal freischalten';
    this.setModeLabel('Bau-Modus · grüne Vorschau ist platzierbar');
  }

  selectBuildOption(type) {
    for (const button of document.querySelectorAll('[data-build]')) button.classList.toggle('active', button.dataset.build === type);
  }

  hideBuild() {
    this.el('build-bar').classList.add('hidden');
    this.el('terrain-bar').classList.add('hidden');
    this.el('tool-belt').classList.remove('hidden');
    this.setModeLabel('');
  }

  showTerrain(type) {
    this.el('tool-belt').classList.add('hidden');
    this.el('build-bar').classList.add('hidden');
    this.el('terrain-bar').classList.remove('hidden');
    this.selectTerrainOption(type);
    this.setModeLabel('Terrain-Modus · Rampen und Gräben formen');
  }

  selectTerrainOption(type) {
    for (const button of document.querySelectorAll('[data-terrain]')) button.classList.toggle('active', button.dataset.terrain === type);
  }

  toast(title, text = '', type = '', duration = 3600) {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.textContent = type === 'danger' ? '!' : type === 'amber' ? '◎' : '◆';
    const content = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = title;
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    content.append(heading, paragraph);
    toast.append(icon, content);
    this.el('toast-stack').append(toast);
    setTimeout(() => {
      toast.classList.add('leaving');
      setTimeout(() => toast.remove(), 260);
    }, duration);
  }

  moment(title, text, duration = 4800) {
    clearTimeout(this.momentTimer);
    this.el('moment-title').textContent = title;
    this.el('moment-text').textContent = text;
    this.el('moment-banner').classList.remove('hidden');
    this.momentTimer = setTimeout(() => this.el('moment-banner').classList.add('hidden'), duration);
  }

  openTerminal(state) {
    this.el('terminal').classList.remove('hidden');
    this.setPrompt('', '');
    this.renderTerminal(state);
    this.switchTab(this.activeTab);
  }

  closeTerminal() {
    this.el('terminal').classList.add('hidden');
  }

  switchTab(tab) {
    this.activeTab = tab;
    for (const button of document.querySelectorAll('[data-tab]')) button.classList.toggle('active', button.dataset.tab === tab);
    for (const section of document.querySelectorAll('.terminal-tab')) section.classList.toggle('active', section.id === `tab-${tab}`);
  }

  renderTerminal(state) {
    const progress = getLevelProgress(state.botanik);
    this.el('terminal-capsule-count').textContent = `${state.capsule.length} / ${state.capsuleCapacity}`;
    this.el('find-nav-count').textContent = state.finds.length;
    this.el('launch-button').disabled = state.capsule.length === 0;
    const manifest = this.el('manifest-list');
    manifest.replaceChildren();
    if (state.capsule.length === 0) {
      manifest.innerHTML = '<div class="empty-state">Die Kapsel ist leer.<br />Schleppe eine vorbereitete Ladung zum Landepunkt oder baue eine Rutsche bis hierher.</div>';
    } else {
      for (const cargo of state.capsule) {
        const result = calculateDelivery(cargo);
        const item = document.createElement('div');
        item.className = 'manifest-item';
        item.innerHTML = `<span>${cargo.decision === 'block' ? '◎' : '╱╱╱'}</span><div><strong>${SPECIES[cargo.species].name} · ${cargo.age} Jahre</strong><small>${cargo.decision === 'block' ? 'Chronik-Block' : 'Hackgut'} · ${cargo.anomalies.filter((anomaly) => anomaly.marked).length} Markierungen · Zustand ${Math.round(cargo.condition)} %</small></div><div><b>${result.credits} ◆</b><small>${result.xp} XP · ${result.finds.length} Funde</small></div>`;
        manifest.append(item);
      }
    }

    const unlocks = this.el('unlock-list');
    unlocks.replaceChildren();
    for (const unlock of Object.values(UNLOCKS)) {
      const unlocked = unlock.id === 'ringCounter' ? state.ringCounter : unlock.id === 'saw2' ? state.sawLevel >= 2 : state.cableKit;
      const available = progress.level >= unlock.level && state.credits >= unlock.cost;
      const card = document.createElement('div');
      card.className = `unlock-card${unlocked ? ' unlocked' : ''}`;
      card.innerHTML = `<strong>${unlock.name}</strong><p>${unlock.description}</p>`;
      if (unlocked) {
        const label = document.createElement('span');
        label.className = 'unlocked-label';
        label.textContent = '✓ Freigeschaltet';
        card.append(label);
      } else {
        const button = document.createElement('button');
        button.dataset.unlock = unlock.id;
        button.disabled = !available;
        button.textContent = progress.level < unlock.level ? `Botanik Stufe ${unlock.level} nötig` : `${unlock.cost} ◆ · freischalten`;
        card.append(button);
      }
      unlocks.append(card);
    }

    this.el('terminal-stats').innerHTML = [
      ['Gelieferte Stämme', state.delivered],
      ['Kapselstarts', state.launchCount],
      ['Gesamterlös', `${state.totalEarned} ◆`],
      ['Baumarten', Object.keys(state.speciesDelivered).length],
      ['Chronik-Funde', state.finds.length],
      ['Botanik Stufe', progress.level]
    ].map(([label, value]) => `<div class="stat"><small>${label}</small><strong>${value}</strong></div>`).join('');
    this.el('camp-stage-2').classList.toggle('active', state.chronology > 0);
    this.renderChronicle(state);
    this.renderFieldGuide();
    this.updateStateInputs(state);
  }

  updateStateInputs(state) {
    this.el('auto-launch').checked = state.autoLaunch;
    this.el('auto-camera').checked = state.autoCamera;
    this.el('terminal-audio').checked = !state.muted;
  }

  renderChronicle(state) {
    const filledCount = TIMELINE.filter((section) => state.finds.some((find) => find.era === section.id)).length;
    this.el('chronicle-completion').textContent = `${filledCount} / ${TIMELINE.length} Abschnitte`;
    const timeline = this.el('timeline');
    timeline.replaceChildren();
    for (const section of TIMELINE) {
      const finds = state.finds.filter((find) => find.era === section.id);
      const element = document.createElement('div');
      element.className = `timeline-section${finds.length > 0 ? ' filled' : ''}`;
      element.innerHTML = `<span class="timeline-rings">${finds.length > 0 ? '◎' : '·'}</span><strong>${section.name}</strong><small>${finds.length > 0 ? `${finds.length} ${finds.length === 1 ? 'Fund' : 'Funde'} gesichert` : section.hint}</small>`;
      timeline.append(element);
    }
    const findsList = this.el('finds-list');
    findsList.replaceChildren();
    if (state.finds.length === 0) findsList.innerHTML = '<div class="empty-state">Noch keine Funde gesichert.<br />Markiere Anomalien am Querschnitt und liefere sie als Block oder geeignetes Hackgut.</div>';
    for (const find of [...state.finds].reverse()) {
      const entry = document.createElement('article');
      entry.className = 'find-entry';
      const era = TIMELINE.find((section) => section.id === find.era)?.name ?? find.era;
      entry.innerHTML = `<small>${era} · ${SPECIES[find.species].name} · ${find.age} Jahre</small><strong>${find.title}</strong><p>${find.text}</p>`;
      findsList.append(entry);
    }
    const catalog = this.el('anomaly-catalog');
    catalog.replaceChildren();
    for (const anomaly of Object.values(ANOMALIES)) {
      const count = state.finds.filter((find) => find.anomalyType === anomaly.id).length;
      const entry = document.createElement('div');
      entry.className = 'catalog-entry';
      entry.innerHTML = `<i style="background:${anomaly.color}"></i><div><strong>${anomaly.name} · ${anomaly.fine ? 'fein' : 'grob'}</strong><p>${anomaly.description}</p></div><span>${count}</span>`;
      catalog.append(entry);
    }
  }

  renderFieldGuide() {
    const guide = this.el('species-guide');
    if (guide.children.length > 0) return;
    for (const species of Object.values(SPECIES)) {
      const entry = document.createElement('div');
      entry.className = 'species-entry';
      entry.innerHTML = `<span>♠</span><strong>${species.name}</strong><p>${species.description}</p><small>Säge Stufe ${species.sawLevel} · Masse ${species.mass}</small>`;
      guide.append(entry);
    }
  }

  openHelp() {
    this.el('help-screen').classList.remove('hidden');
  }

  closeHelp() {
    this.el('help-screen').classList.add('hidden');
  }
}
