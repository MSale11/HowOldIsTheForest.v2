import * as THREE from 'three';
import { ANOMALIES, BUILD_COSTS, SPECIES } from './domain/content.js';
import { anomalyAtPoint, createScan, markAnomaly, ringAtPoint } from './domain/chronology.js';
import { createCargo } from './domain/economy.js';
import { generateForest } from './domain/forest.js';
import { addCargoToCapsule, createInitialState, launchCapsule as launchCapsuleState, purchaseUnlock } from './domain/state.js';
import { Soundscape } from './systems/audio.js';
import { closestPointOnSegment, distance2D, findConnectingSegment, findEndpointSnap, findSegmentForCargo } from './systems/logistics.js';
import { Player } from './systems/player.js';
import { GameUI } from './systems/ui.js';
import { ForestWorld } from './systems/world.js';

const PLAY_MODES = new Set(['third', 'build', 'terrain', 'minigame']);
const MOVE_MODES = new Set(['third', 'build', 'terrain']);
const UP = new THREE.Vector3(0, 1, 0);

export class Game {
  constructor(canvas, assets = null) {
    this.canvas = canvas;
    this.assets = assets;
    this.state = createInitialState();
    this.trees = generateForest();
    this.world = new ForestWorld(canvas, this.trees, assets);
    this.player = new Player(this.world.scene, this.world.camera, this.world.terrain, assets);
    this.audio = new Soundscape();
    this.ui = new GameUI();
    this.ui.bind(this);
    this.mode = 'start';
    this.returnMode = 'third';
    this.helpReturnMode = 'third';
    this.started = false;
    this.tool = 'scanner';
    this.player.setTool(this.tool);
    this.keys = {};
    this.targetTree = null;
    this.felling = null;
    this.fallings = [];
    this.analysisTree = null;
    this.hoverAnomaly = null;
    this.decisionTree = null;
    this.draggedTree = null;
    this.buildType = 'chute';
    this.buildRotation = 0;
    this.buildSnapshot = null;
    this.buildContinuation = null;
    this.terrainType = 'ramp';
    this.terrainSnapshot = null;
    this.segments = [];
    this.nextSegmentId = 1;
    this.cargoVelocities = new Map();
    this.cargoCooldowns = new Map();
    this.damageWarnings = new Set();
    this.momentsShown = new Set();
    this.scanHideAt = null;
    this.elapsed = 0;
    this.lastFrame = performance.now();
    this.promptAccumulator = 0;
    this.objectiveAccumulator = 0;
    this.stats = { scanned: false, felled: false, analyzed: false, decided: false, delivered: false, launched: false, built: false };
    this.bindEvents();
    this.ui.updateState(this.state);
    this.ui.setTool(this.tool, this.state);
    this.ui.setObjective(this.getObjective());
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.world.resize());
    document.addEventListener('pointerlockchange', () => this.onPointerLockChange());
    document.addEventListener('pointerlockerror', () => {
      if (this.started && PLAY_MODES.has(this.mode)) {
        this.returnMode = this.mode;
        this.mode = 'pause';
        this.ui.showPause(true);
      }
    });
    document.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement === this.canvas && PLAY_MODES.has(this.mode)) {
        this.player.handleMouse(event.movementX, event.movementY);
      } else if (this.mode === 'analysis') {
        this.updateAnalysisMouse(event.clientX, event.clientY);
      }
    });
    this.canvas.addEventListener('mousedown', (event) => this.onCanvasMouseDown(event));
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    document.addEventListener('keydown', (event) => this.onKeyDown(event));
    document.addEventListener('keyup', (event) => {
      this.keys[event.code] = false;
    });
  }

  onPointerLockChange() {
    const locked = document.pointerLockElement === this.canvas;
    if (locked) {
      this.ui.showPause(false);
      return;
    }
    this.keys = {};
    if (this.started && PLAY_MODES.has(this.mode)) {
      this.returnMode = this.mode;
      this.mode = 'pause';
      this.ui.showPause(true);
      this.ui.setPrompt('', '');
    }
  }

  onCanvasMouseDown(event) {
    if (this.mode === 'analysis') {
      if (event.button === 0) this.handleAnalysisClick();
      return;
    }
    if (!PLAY_MODES.has(this.mode)) return;
    if (document.pointerLockElement !== this.canvas) {
      this.requestLock();
      return;
    }
    if (event.button === 0) this.primaryAction();
    if (event.button === 2) this.secondaryAction();
  }

  onKeyDown(event) {
    if (event.code === 'Tab') {
      event.preventDefault();
      if (!event.repeat) this.toggleTerminal();
      return;
    }
    if (event.code === 'KeyM' && !event.repeat) {
      this.toggleAudio();
      return;
    }
    if (event.code === 'KeyH' && !event.repeat) {
      if (this.mode === 'help') this.closeHelp();
      else this.openHelp();
      return;
    }
    if (event.code === 'Escape') {
      if (this.mode === 'analysis') this.exitAnalysis();
      else if (this.mode === 'decision') this.closeDecision(true);
      else if (this.mode === 'terminal') this.closeTerminal();
      else if (this.mode === 'help') this.closeHelp();
      else if (this.mode === 'build') this.exitBuild();
      else if (this.mode === 'terrain') this.exitTerrain();
      else if (this.mode === 'pause') this.resume();
      else if (PLAY_MODES.has(this.mode)) document.exitPointerLock();
      return;
    }
    if (this.mode === 'minigame' && event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) this.hitSaw();
      return;
    }
    if (!MOVE_MODES.has(this.mode)) return;
    this.keys[event.code] = true;
    if (event.repeat) return;
    if (event.code === 'KeyB') this.toggleBuild();
    else if (event.code === 'KeyT') this.toggleTerrain();
    else if (event.code === 'KeyF' && this.mode === 'third') this.toggleDrag();
    else if (event.code === 'KeyQ' && this.mode === 'third') this.cycleTool(-1);
    else if (event.code === 'KeyE' && this.mode === 'third') this.cycleTool(1);
    else if (event.code === 'KeyR' && this.mode === 'build') this.rotateBuild();
    else if (event.code === 'KeyX' && this.mode === 'build') this.dismantleSegment();
    else if (event.code === 'Digit1') {
      if (this.mode === 'build') this.selectBuild('chute');
      else if (this.mode === 'terrain') this.selectTerrain('ramp');
      else this.selectTool('scanner');
    } else if (event.code === 'Digit2') {
      if (this.mode === 'build') this.selectBuild('cable');
      else if (this.mode === 'terrain') this.selectTerrain('ditch');
      else this.selectTool('saw');
    }
  }

  requestLock() {
    if (!PLAY_MODES.has(this.mode)) return;
    try {
      const request = this.canvas.requestPointerLock();
      if (request?.catch) request.catch(() => this.ui.showPause(true));
    } catch {
      this.ui.showPause(true);
    }
  }

  start() {
    this.started = true;
    this.mode = 'third';
    this.audio.start();
    this.ui.showGame();
    this.ui.updateState(this.state);
    this.ui.setTool(this.tool, this.state);
    this.requestLock();
    this.ui.toast('Willkommen bei der zweiten Ernte', 'Scanner ist aktiv. Pinge mit LMB oder RMB einen Baum an.', 'amber', 5200);
  }

  resume() {
    this.ui.showPause(false);
    this.mode = this.returnMode === 'pause' ? 'third' : this.returnMode;
    if (!PLAY_MODES.has(this.mode)) this.mode = 'third';
    this.requestLock();
  }

  setMuted(muted) {
    this.state.muted = muted;
    this.audio.setMuted(muted);
    this.ui.updateState(this.state);
  }

  toggleAudio() {
    this.setMuted(!this.state.muted);
  }

  openHelp() {
    if (this.mode === 'help' || this.mode === 'start' || this.mode === 'decision') return;
    this.helpReturnMode = this.mode;
    this.mode = 'help';
    this.ui.openHelp();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  closeHelp() {
    this.ui.closeHelp();
    this.mode = this.helpReturnMode;
    if (PLAY_MODES.has(this.mode)) this.requestLock();
  }

  selectTool(tool) {
    if (this.mode !== 'third') return;
    this.tool = tool;
    this.player.setTool(tool);
    this.ui.setTool(tool, this.state);
    this.ui.hideScan();
  }

  cycleTool(direction) {
    const tools = ['scanner', 'saw'];
    const index = tools.indexOf(this.tool);
    this.selectTool(tools[(index + direction + tools.length) % tools.length]);
  }

  primaryAction() {
    if (this.mode === 'minigame') {
      this.hitSaw();
      return;
    }
    if (this.mode === 'build') {
      this.placeSegment();
      return;
    }
    if (this.mode === 'terrain') {
      this.applyTerrainModification();
      return;
    }
    if (this.mode !== 'third') return;
    const leaned = this.fallings.find((falling) => falling.leaned);
    if (leaned) {
      this.clearLean(leaned);
      return;
    }
    const interaction = this.getNearbyInteraction();
    if (interaction?.type === 'console') {
      this.toggleTerminal();
      return;
    }
    const tree = interaction?.tree;
    if (this.tool === 'scanner') {
      if (tree) {
        if (tree.status === 'felled' && tree.scanned && this.state.ringCounter && this.state.autoCamera && interaction.area === 'stump') this.enterAnalysis(tree);
        else this.scanTree(tree);
      } else {
        const aimed = this.getAimedTree(38);
        if (aimed) this.scanTree(aimed);
        else this.ui.toast('Kein Baum im Scanner-Feld', 'Richte die Bildmitte auf einen Stamm oder gehe näher heran.');
      }
      return;
    }
    if (tree?.status === 'standing') {
      this.startFelling(tree);
    } else if (tree?.status === 'felled' && !tree.decision) {
      this.openDecision(tree);
    } else if (tree?.cargo && !tree.delivered) {
      this.ui.toast('Ladung ist vorbereitet', 'Drücke F zum Schleppen oder baue mit B eine Rutsche unter der Ladung.');
    } else {
      this.ui.toast('Kein fällbarer Stamm in Reichweite', 'Gehe näher an einen Baum. Mit 1 wechselt du zum Scanner.');
    }
  }

  secondaryAction() {
    if (this.mode !== 'third') return;
    const interaction = this.getNearbyInteraction();
    const tree = interaction?.tree;
    if (tree?.status === 'felled' && this.state.ringCounter) {
      this.enterAnalysis(tree);
      return;
    }
    const target = tree ?? this.getAimedTree(38);
    if (target) this.scanTree(target);
    else this.ui.toast('Scanner ohne Ziel', 'Ein Baum muss in der Bildmitte oder in Reichweite sein.');
  }

  getAimedTree(maximumDistance = 38) {
    const cameraDirection = this.world.camera.getWorldDirection(new THREE.Vector3());
    let best = null;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const tree of this.trees) {
      if (tree.status !== 'standing') continue;
      const view = this.world.treeViews.get(tree.id);
      const center = view.basePosition.clone().add(new THREE.Vector3(0, Math.min(tree.height * 0.55, 5), 0));
      const toTree = center.sub(this.world.camera.position);
      const distance = toTree.length();
      if (distance > maximumDistance || distance < 0.1) continue;
      const dot = toTree.normalize().dot(cameraDirection);
      if (dot < 0.88) continue;
      const score = dot * 10 - distance * 0.025;
      if (score > bestScore) {
        best = tree;
        bestScore = score;
      }
    }
    return best;
  }

  getNearbyInteraction() {
    let best = null;
    const consoleDistance = distance2D(this.player.position, this.world.consolePosition);
    if (consoleDistance < 4.2) best = { type: 'console', distance: consoleDistance };
    for (const tree of this.trees) {
      if (tree.delivered || tree.status === 'falling') continue;
      const view = this.world.treeViews.get(tree.id);
      const stumpDistance = distance2D(this.player.position, view.basePosition);
      if (tree.status === 'standing') {
        const distance = stumpDistance - tree.radius;
        if (distance < 5 && (!best || distance < best.distance)) best = { type: 'tree', tree, area: 'standing', distance };
        continue;
      }
      if (tree.status !== 'felled') continue;
      const cargoPosition = this.world.getCargoPosition(tree);
      const cargoDistance = distance2D(this.player.position, cargoPosition);
      const useCargo = cargoDistance < stumpDistance;
      const distance = Math.min(stumpDistance, cargoDistance) - tree.radius;
      if (distance < 5.6 && (!best || distance < best.distance)) {
        const area = useCargo ? tree.cargo ? 'cargo' : 'log' : 'stump';
        best = { type: 'tree', tree, area, distance };
      }
    }
    return best;
  }

  updateTargetAndPrompt() {
    if (this.mode !== 'third') return;
    const leaned = this.fallings.find((falling) => falling.leaned);
    if (leaned) {
      this.ui.setPrompt('LMB', 'Unten durchsägen und den lehnenden Stamm zu Fall bringen', true);
      return;
    }
    if (this.draggedTree) {
      const mass = this.draggedTree.cargo.mass.toFixed(1);
      this.ui.setPrompt('F', `Ladung ablegen · Masse ${mass} · Zustand ${Math.round(this.draggedTree.condition)} %`, true);
      return;
    }
    const interaction = this.getNearbyInteraction();
    const aimed = this.getAimedTree(this.tool === 'scanner' ? 38 : 14);
    const target = interaction?.tree ?? aimed;
    this.targetTree = target;
    this.world.setTarget(target, target ? target.status === 'felled' || this.state.sawLevel >= SPECIES[target.species].sawLevel : true);
    if (interaction?.type === 'console') {
      this.ui.setPrompt('LMB', 'Camp-Terminal öffnen', true);
      return;
    }
    const tree = interaction?.tree;
    if (tree?.status === 'standing') {
      const required = SPECIES[tree.species].sawLevel;
      if (this.tool === 'saw') {
        this.ui.setPrompt('LMB', this.state.sawLevel >= required ? `${SPECIES[tree.species].name} fällen · Fallrichtung vom Standpunkt weg` : `Säge Stufe ${required} nötig · RMB scannt den Baum`, true);
      } else {
        this.ui.setPrompt('LMB', `${SPECIES[tree.species].name} scannen`, true);
      }
      return;
    }
    if (tree?.status === 'felled') {
      if (!tree.decision && interaction.area !== 'cargo') {
        this.ui.setPrompt('LMB', this.tool === 'saw' ? 'Zerteilen: Hackgut oder Chronik-Block' : tree.scanned && this.state.ringCounter ? 'Ring-Analyse am frischen Querschnitt' : 'Frischen Querschnitt scannen', true);
      } else if (tree.cargo) {
        this.ui.setPrompt('F', `${tree.decision === 'block' ? 'Chronik-Block' : 'Hackgut'} schleppen · LMB mit Säge für Details`, true);
      }
      return;
    }
    if (aimed && this.tool === 'scanner') this.ui.setPrompt('LMB', 'Scanner-Ping · Art, Alter und Rohholz-Wert', true);
    else this.ui.setPrompt('', '');
  }

  scanTree(tree) {
    const view = this.world.treeViews.get(tree.id);
    const distance = distance2D(this.player.position, view.basePosition);
    if (distance > 42) {
      this.ui.toast('Außerhalb der Scanner-Reichweite', 'Gehe näher an den Baum heran.');
      return;
    }
    const firstScan = !tree.scanned;
    tree.scanned = true;
    this.stats.scanned = true;
    const scan = createScan(tree);
    this.ui.showScan(tree, scan, distance, this.state);
    this.world.spawnPing(tree);
    this.audio.ping();
    this.scanHideAt = this.elapsed + 10;
    if (firstScan && tree.species === 'mammoth') {
      this.ui.moment('Ein Riese aus hundert Katastrophen', 'Die tiefsten Ringe tragen dieselbe Signatur wie die jungen Arten. Für die Fällung fehlt dir noch Säge Stufe 3 – sein Chronik-Anriss ist bereits lesbar.', 6000);
    }
  }

  startFelling(tree) {
    const definition = SPECIES[tree.species];
    if (this.state.sawLevel < definition.sawLevel) {
      this.audio.error();
      this.ui.toast(`Säge Stufe ${definition.sawLevel} benötigt`, tree.species === 'mammoth' ? 'Das Chrono-Mammut bleibt im Prototyp ein sichtbarer Progression-Anriss.' : 'Schalte die bessere Säge im Camp-Terminal frei.', 'danger');
      return;
    }
    const view = this.world.treeViews.get(tree.id);
    const distance = distance2D(this.player.position, view.basePosition);
    if (distance > 6.2 + tree.radius) {
      this.ui.toast('Zu weit vom Stamm entfernt', 'Gehe näher heran, um sicher zu sägen.');
      return;
    }
    const direction = view.basePosition.clone().sub(this.player.position);
    direction.y = 0;
    if (direction.lengthSq() < 0.01) direction.set(0, 0, -1);
    direction.normalize();
    const lean = this.findLeanTree(tree, direction);
    const needed = tree.species === 'pioneer' ? 3 : tree.species === 'mammoth' ? 6 : 4;
    const zoneWidth = Math.max(0.12, 0.25 - (definition.sawLevel - 1) * 0.035 + (this.state.sawLevel - definition.sawLevel) * 0.04);
    const zoneStart = 0.2 + Math.random() * (0.75 - zoneWidth);
    this.felling = {
      tree,
      direction,
      lean,
      needed,
      hits: 0,
      misses: 0,
      position: 0,
      movementDirection: 1,
      speed: 0.72 + definition.sawLevel * 0.13 - (this.state.sawLevel - 1) * 0.08,
      zoneStart,
      zoneWidth,
      feedback: 'Bereit …',
      feedbackType: ''
    };
    this.mode = 'minigame';
    this.ui.showMinigame(this.felling, tree);
    this.ui.setPrompt('', '');
  }

  findLeanTree(tree, direction) {
    const view = this.world.treeViews.get(tree.id);
    const length = tree.height * 0.72;
    let closest = null;
    let closestProjection = Number.POSITIVE_INFINITY;
    for (const other of this.trees) {
      if (other.id === tree.id || other.status !== 'standing') continue;
      const otherView = this.world.treeViews.get(other.id);
      const relative = otherView.basePosition.clone().sub(view.basePosition);
      relative.y = 0;
      const projection = relative.dot(direction);
      if (projection < 2 || projection > length) continue;
      const perpendicular = relative.clone().addScaledVector(direction, -projection).length();
      if (perpendicular < tree.radius + other.radius + 0.8 && projection < closestProjection) {
        closest = { tree: other, angle: Math.min(1.12, 0.68 + other.radius * 0.12) };
        closestProjection = projection;
      }
    }
    return closest;
  }

  updateMinigame(dt) {
    if (!this.felling) return;
    const felling = this.felling;
    felling.position += felling.movementDirection * felling.speed * dt;
    if (felling.position >= 1) {
      felling.position = 1;
      felling.movementDirection = -1;
    } else if (felling.position <= 0) {
      felling.position = 0;
      felling.movementDirection = 1;
    }
    this.world.setTreeWobble(felling.tree, 0.006 + felling.hits * 0.004, this.elapsed);
    this.ui.updateMinigame(felling);
  }

  hitSaw() {
    if (!this.felling || this.mode !== 'minigame') return;
    const felling = this.felling;
    const hit = felling.position >= felling.zoneStart && felling.position <= felling.zoneStart + felling.zoneWidth;
    this.audio.saw(hit);
    if (hit) {
      felling.hits += 1;
      felling.feedback = 'Sauberer Schnitt – weiter im Rhythmus';
      felling.feedbackType = 'good';
      felling.speed += 0.055;
      const view = this.world.treeViews.get(felling.tree.id);
      this.world.spawnParticles(view.basePosition.clone().add(new THREE.Vector3(0, 1, 0)), 0xd7b47a, 10);
      if (felling.hits >= felling.needed) {
        this.beginFall(false);
        return;
      }
      felling.zoneStart = 0.15 + Math.random() * (0.8 - felling.zoneWidth);
    } else {
      felling.misses += 1;
      felling.feedback = felling.position < felling.zoneStart ? 'Zu früh – der Stamm zuckt unkontrolliert' : 'Zu spät – die Klinge verkantet';
      felling.feedbackType = 'miss';
      felling.direction.applyAxisAngle(UP, (Math.random() - 0.5) * 0.22);
      if (felling.misses >= 4) {
        this.beginFall(true);
        return;
      }
    }
    this.ui.updateMinigame(felling);
  }

  beginFall(uncontrolled) {
    const felling = this.felling;
    if (!felling) return;
    this.ui.hideMinigame();
    this.world.setTreeWobble(felling.tree, 0, 0);
    felling.tree.status = 'falling';
    this.fallings.push({
      tree: felling.tree,
      direction: felling.direction,
      lean: felling.lean,
      angle: 0,
      velocity: uncontrolled ? 0.22 : 0.45,
      uncontrolled,
      leaned: false,
      leanCleared: false
    });
    this.felling = null;
    this.mode = 'third';
    this.ui.setTool(this.tool, this.state);
    if (uncontrolled) this.ui.toast('Unkontrollierter Fall', 'Die schlechten Schnitte haben die Fallrichtung verändert. Achte auf Nachbarn.', 'danger');
  }

  updateFallings(dt) {
    for (let index = this.fallings.length - 1; index >= 0; index -= 1) {
      const falling = this.fallings[index];
      if (falling.leaned) continue;
      falling.velocity += dt * (falling.uncontrolled ? 0.32 : 0.85);
      falling.angle += falling.velocity * dt;
      if (falling.lean && !falling.leanCleared && falling.angle >= falling.lean.angle) {
        falling.angle = falling.lean.angle;
        falling.leaned = true;
        this.world.setTreeFallAngle(falling.tree, falling.direction, falling.angle);
        this.audio.error();
        this.ui.toast('Der Stamm lehnt am Nachbarn', 'LMB drücken, um unten durchzusägen und den Fall zu vollenden.', 'amber', 5200);
        continue;
      }
      this.world.setTreeFallAngle(falling.tree, falling.direction, falling.angle);
      if (falling.angle >= Math.PI / 2) {
        this.world.completeFelling(falling.tree, falling.direction);
        falling.tree.status = 'felled';
        this.stats.felled = true;
        this.audio.fall();
        this.world.spawnParticles(this.world.getCargoPosition(falling.tree), 0x9a7650, 26);
        this.fallings.splice(index, 1);
        this.ui.toast('Frischer Querschnitt freigelegt', 'Scanner wählen und am Stumpf scannen. Mit Säge am Stamm entscheidest du über Hackgut oder Block.', 'amber', 5200);
      }
    }
  }

  clearLean(falling) {
    falling.leanCleared = true;
    falling.leaned = false;
    falling.velocity = 0.28;
    falling.direction.applyAxisAngle(UP, 0.28);
    this.audio.saw(true);
    this.ui.toast('Fallbahn korrigiert', 'Der Stamm rutscht am Nachbarn vorbei.');
  }

  enterAnalysis(tree) {
    if (!this.state.ringCounter) {
      this.scanTree(tree);
      this.ui.toast('Ring-Zähler noch nicht freigeschaltet', 'Liefere Holz, starte die Kapsel und kaufe Scan-Stufe 2 im Terminal.', 'amber');
      return;
    }
    if (tree.status !== 'felled') {
      this.ui.toast('Noch kein frischer Querschnitt', 'Fälle den Baum zuerst. Stehende Stämme kannst du grob scannen.');
      return;
    }
    if (!tree.scanned) this.scanTree(tree);
    if (!tree.anomaliesRevealed) {
      tree.anomaliesRevealed = true;
      this.world.updateRingTexture(tree);
    }
    this.mode = 'analysis';
    this.analysisTree = tree;
    this.hoverAnomaly = null;
    this.world.prepareAnalysis();
    this.player.setAnalysisCamera(this.world.getStumpPosition(tree), tree.radius);
    this.world.setAnalysisTool(true);
    this.ui.showAnalysis(tree);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.audio.ping();
  }

  updateAnalysisMouse(clientX, clientY) {
    const tree = this.analysisTree;
    if (!tree || this.mode !== 'analysis') return;
    const rectangle = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2((clientX - rectangle.left) / rectangle.width * 2 - 1, -((clientY - rectangle.top) / rectangle.height) * 2 + 1);
    const point = this.world.getCrossSectionPoint(tree, ndc);
    this.hoverAnomaly = null;
    if (point) {
      const ring = ringAtPoint(tree, point);
      if (ring !== null && ring > tree.ringsCounted) {
        tree.ringsCounted = ring;
        this.audio.tick();
        if (ring >= Math.ceil(tree.age * 0.85)) this.stats.analyzed = true;
      }
      this.hoverAnomaly = anomalyAtPoint(tree, point);
      if (this.hoverAnomaly?.type === 'brand' && tree.age >= 250 && !this.momentsShown.has(tree.id)) {
        this.momentsShown.add(tree.id);
        this.ui.moment('Den Block nicht gehäckselt hochschicken', 'Um die pechschwarze Narbe stehen stumme, deformierte Ringe. Als Block bleibt ihre Position und damit die Geschichte lesbar.', 6200);
        this.audio.mark();
      }
    }
    this.ui.moveCursor(clientX, clientY, this.hoverAnomaly);
    this.ui.updateAnalysis(tree, this.hoverAnomaly);
  }

  handleAnalysisClick() {
    const tree = this.analysisTree;
    const anomaly = this.hoverAnomaly;
    if (!tree || !anomaly) {
      this.audio.tick();
      return;
    }
    const marked = markAnomaly(tree, anomaly.id);
    if (!marked) {
      this.ui.toast('Anomalie bereits vorgemerkt', 'Sie wird bei der Kapselauswertung berücksichtigt.');
      return;
    }
    this.stats.analyzed = true;
    this.world.updateRingTexture(tree);
    this.audio.mark();
    const definition = ANOMALIES[anomaly.type];
    this.ui.toast(`${definition.name} vorgemerkt`, definition.fine ? 'Feine Spur: Nur ein unbeschädigter Block bewahrt sie bis zur Auswertung.' : 'Grobe Spur: Überlebt auch Hackgut, verliert dort aber den Ringkontext.', 'amber');
    this.ui.updateAnalysis(tree, anomaly);
    if (tree.anomalies.every((item) => item.marked)) this.ui.moment('Die Chronik dieses Baums ist vorgemerkt', 'Jetzt entscheidet die Transportform: Block bewahrt Reihenfolge und feine Einschlüsse, Hackgut bringt mehr Credits.', 5200);
  }

  exitAnalysis(requestLock = true) {
    if (this.mode !== 'analysis') return;
    this.ui.hideAnalysis();
    this.world.setAnalysisTool(false);
    this.mode = 'third';
    this.analysisTree = null;
    this.hoverAnomaly = null;
    this.ui.setTool(this.tool, this.state);
    if (requestLock) this.requestLock();
  }

  openDecision(tree) {
    if (tree.status !== 'felled' || tree.decision) return;
    this.decisionTree = tree;
    this.mode = 'decision';
    this.ui.showDecision(tree);
    this.ui.setPrompt('', '');
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  closeDecision(reanalyze = false) {
    const tree = this.decisionTree;
    this.ui.hideDecision();
    this.decisionTree = null;
    if (reanalyze && tree && this.state.ringCounter) this.enterAnalysis(tree);
    else {
      this.mode = 'third';
      this.requestLock();
    }
  }

  chooseDecision(decision) {
    const tree = this.decisionTree;
    if (!tree) return;
    tree.decision = decision;
    tree.cargo = createCargo(tree, decision);
    this.world.applyDecision(tree, decision);
    this.stats.decided = true;
    this.ui.hideDecision();
    this.decisionTree = null;
    this.mode = 'third';
    this.audio.build();
    this.requestLock();
    const fineMarked = tree.anomalies.some((anomaly) => anomaly.marked && ANOMALIES[anomaly.type].fine);
    if (decision === 'chopped' && fineMarked) {
      this.ui.moment('Feine Spuren sind im Hackgut verloren', 'Die Bernstein-Taschen werden beim Zerteilen zerstört. Grobe Narben bleiben lesbar, ihre Position in der Ringfolge jedoch nicht.', 5600);
    } else {
      this.ui.toast(decision === 'block' ? 'Chronik-Block vorbereitet' : 'Hackgut vorbereitet', decision === 'block' ? 'Schwere Ladung: F zum Schleppen oder eine Rutsche beziehungsweise Seilbahn bauen.' : 'Leichtere Ladung und +35 % Holzpreis: F zum Schleppen oder Transport bauen.', 'amber');
    }
  }

  toggleDrag() {
    if (this.draggedTree) {
      this.draggedTree = null;
      this.cargoCooldowns.set(this.lastDraggedId, 0.5);
      this.audio.build();
      return;
    }
    const interaction = this.getNearbyInteraction();
    const tree = interaction?.tree;
    if (!tree?.cargo || tree.delivered) {
      this.ui.toast('Keine vorbereitete Ladung in Reichweite', 'Wähle am gefällten Stamm mit der Säge und LMB zuerst Hackgut oder Block.');
      return;
    }
    if (this.state.capsule.length >= this.state.capsuleCapacity) {
      this.ui.toast('Die Kapsel ist voll', 'Öffne mit Tab das Terminal und starte sie vor dem nächsten Transport.', 'danger');
      return;
    }
    this.draggedTree = tree;
    this.lastDraggedId = tree.id;
    tree.transport = null;
    this.cargoVelocities.set(tree.id, new THREE.Vector3());
    this.audio.build();
    this.ui.toast('Ladung aufgenommen', `Masse ${tree.cargo.mass.toFixed(1)} · schwere Stämme verlangsamen dich und steiles Gelände deutlich.`, '', 3000);
  }

  updateDragging(dt) {
    const tree = this.draggedTree;
    if (!tree) return;
    if (tree.cargo.mass > 1.4 && this.player.slope > 1.15) {
      this.draggedTree = null;
      this.cargoCooldowns.set(tree.id, 0.8);
      this.cargoVelocities.set(tree.id, new THREE.Vector3());
      this.audio.error();
      this.ui.toast('Zu steil für den Handtransport', 'Die Ladung wird abgesetzt. Baue eine Rutsche, forme eine Rampe oder nutze eine Seilbahn.', 'danger', 5200);
      return;
    }
    const forward = this.player.getForward();
    const position = this.player.position.clone().addScaledVector(forward, -(2.1 + tree.radius));
    position.y = this.world.terrain.heightAt(position.x, position.z) + tree.radius * 0.9;
    this.world.setCargoTransform(tree, position);
    if (this.player.slope > 0.82 && this.player.speed > 1.5) {
      tree.condition = Math.max(0, tree.condition - dt * 2.2);
      this.warnTransportDamage(tree, 'Raues Gelände beschädigt die Ladung');
    }
    if (distance2D(position, this.world.capsulePosition) < 4.25) this.deliverCargo(tree);
  }

  warnTransportDamage(tree, title) {
    if (tree.condition < 65 && !this.damageWarnings.has(tree.id)) {
      this.damageWarnings.add(tree.id);
      this.audio.error();
      this.ui.toast(title, tree.condition < 40 ? 'Feine Anomalien sind jetzt beschädigt. Langsamere Rutschen oder die Seilbahn schonen die Ladung.' : 'Vorsicht: Unter 40 % Zustand gehen feine Bernstein-Funde verloren.', 'danger', 5200);
    }
  }

  updateCargoPhysics(dt) {
    for (const tree of this.trees) {
      if (!tree.cargo || tree.delivered || tree === this.draggedTree) continue;
      const cooldown = Math.max(0, (this.cargoCooldowns.get(tree.id) ?? 0) - dt);
      this.cargoCooldowns.set(tree.id, cooldown);
      let position = this.world.getCargoPosition(tree);
      if (tree.transport) {
        this.updateTransport(tree, dt);
        continue;
      }
      if (cooldown <= 0) {
        const nearby = findSegmentForCargo(position, this.segments);
        if (nearby) {
          tree.transport = { segmentId: nearby.segment.id, t: nearby.t, speed: nearby.segment.type === 'cable' ? 5 : 2.4 };
          this.audio.build();
          if (!this.momentsShown.has(`transport-${nearby.segment.type}`)) {
            this.momentsShown.add(`transport-${nearby.segment.type}`);
            this.ui.toast(nearby.segment.type === 'cable' ? 'Seilbahn hat die Ladung aufgenommen' : 'Die Rutsche läuft', nearby.segment.type === 'cable' ? 'Die Ladung schwebt jetzt geländeunabhängig zum nächsten Anker.' : 'An Segmentenden springt die Ladung auf passende Anschlüsse über.', 'amber');
          }
          continue;
        }
      }
      const velocity = this.cargoVelocities.get(tree.id) ?? new THREE.Vector3();
      const gradient = this.world.terrain.gradientAt(position.x, position.z);
      velocity.x += -gradient.x * dt * 3.4;
      velocity.z += -gradient.z * dt * 3.4;
      velocity.multiplyScalar(Math.exp(-dt * (1.25 + tree.cargo.mass * 0.15)));
      position.addScaledVector(velocity, dt);
      position.x = THREE.MathUtils.clamp(position.x, -82, 82);
      position.z = THREE.MathUtils.clamp(position.z, -82, 82);
      position.y = this.world.terrain.heightAt(position.x, position.z) + tree.radius * 0.9;
      this.cargoVelocities.set(tree.id, velocity);
      if (velocity.lengthSq() > 0.16) {
        const direction = velocity.clone().normalize();
        const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, direction);
        this.world.setCargoTransform(tree, position, quaternion);
      } else {
        this.world.setCargoTransform(tree, position);
      }
      const speed = velocity.length();
      if (speed > 6 && tree.anomalies.some((anomaly) => ANOMALIES[anomaly.type].fine)) {
        tree.condition = Math.max(0, tree.condition - (speed - 6) * dt * 1.35);
        this.warnTransportDamage(tree, 'Zu raue Fahrt für feine Einschlüsse');
      }
      if (distance2D(position, this.world.capsulePosition) < 4.25) this.deliverCargo(tree);
    }
  }

  updateTransport(tree, dt) {
    const transport = tree.transport;
    const segment = this.segments.find((item) => item.id === transport.segmentId);
    if (!segment) {
      tree.transport = null;
      return;
    }
    const difference = segment.end.clone().sub(segment.start);
    const length = Math.max(0.1, difference.length());
    if (segment.type === 'chute') transport.speed += Math.max(0, -difference.y / length) * dt * 7;
    transport.speed = Math.min(segment.type === 'cable' ? 8 : 12, transport.speed + dt * 0.35);
    transport.t += transport.speed * dt / length;
    const position = this.world.getTransportPosition(segment, Math.min(1, transport.t));
    this.world.setCargoTransform(tree, position);
    if (transport.t >= 1) {
      const next = findConnectingSegment(this.segments, segment);
      if (next) {
        tree.transport = { segmentId: next.id, t: 0, speed: next.type === 'cable' ? 5 : Math.max(2.4, transport.speed * 0.75) };
        this.audio.build();
      } else {
        tree.transport = null;
        this.cargoCooldowns.set(tree.id, 1);
        const velocity = difference.normalize().multiplyScalar(transport.speed * 0.65);
        velocity.y = 0;
        this.cargoVelocities.set(tree.id, velocity);
        const end = segment.end.clone();
        end.y = this.world.terrain.heightAt(end.x, end.z) + tree.radius * 0.9;
        this.world.setCargoTransform(tree, end);
      }
    }
    if (distance2D(position, this.world.capsulePosition) < 4.4) this.deliverCargo(tree);
  }

  deliverCargo(tree) {
    if (tree.delivered) return;
    tree.cargo.condition = tree.condition;
    tree.cargo.ringsCounted = tree.ringsCounted;
    tree.cargo.anomalies = tree.anomalies.map((anomaly) => ({ ...anomaly }));
    const result = addCargoToCapsule(this.state, tree.cargo);
    if (!result.ok) {
      this.cargoCooldowns.set(tree.id, 2);
      this.ui.toast('Kapsel ist voll', result.reason, 'danger');
      return;
    }
    tree.delivered = true;
    tree.transport = null;
    if (this.draggedTree === tree) this.draggedTree = null;
    this.stats.delivered = true;
    this.world.removeCargo(tree);
    this.world.capsulePulse = 1.2;
    this.audio.delivery();
    this.ui.updateState(this.state);
    this.ui.toast('Ladung gewogen und erfasst', `${this.state.capsule.length} / ${this.state.capsuleCapacity} in der Kapsel · Tab öffnet Lieferschein und Auszahlung.`, 'amber');
    if (result.autoLaunch) this.launchCapsule();
  }

  launchCapsule() {
    const result = launchCapsuleState(this.state);
    if (!result.ok) {
      this.audio.error();
      this.ui.toast('Nichts auszuzahlen', result.reason);
      return;
    }
    this.stats.launched = true;
    this.world.launchAnimation();
    this.audio.launch();
    if (this.state.chronology > 0) this.world.setCampStage(2);
    this.ui.updateState(this.state);
    const lostText = result.lostAnomalies.length > 0 ? ` ${result.lostAnomalies.length} feine Spuren gingen bei Verarbeitung oder Transport verloren.` : '';
    this.ui.moment(`Zahltag · +${result.credits} Credits · +${result.xp} Botanik`, `${result.cargoCount} ${result.cargoCount === 1 ? 'Ladung' : 'Ladungen'} ausgewertet · ${result.finds.length} Chronik-Funde gesichert.${lostText}`, 6200);
  }

  buyUnlock(unlockId) {
    const result = purchaseUnlock(this.state, unlockId);
    if (!result.ok) {
      this.audio.error();
      this.ui.toast('Freischaltung nicht möglich', result.reason, 'danger');
      return;
    }
    this.audio.mark();
    this.ui.updateState(this.state);
    this.ui.toast(`${result.unlock.name} freigeschaltet`, result.unlock.description, 'amber', 5200);
    if (unlockId === 'ringCounter') {
      for (const tree of this.trees) {
        if (tree.anomaliesRevealed) continue;
        tree.anomaliesRevealed = true;
        this.world.updateRingTexture(tree);
      }
      this.ui.moment('Scan-Stufe 2 ist bereit', 'Gehe zu einem frischen Stumpf und öffne die Ring-Analyse. Fahre von der Rinde zur Mitte und klicke sichtbare Anomalien an.', 5600);
    }
  }

  toggleTerminal() {
    if (this.mode === 'terminal') {
      this.closeTerminal();
      return;
    }
    if (!this.started || !['third', 'build', 'terrain', 'analysis'].includes(this.mode)) return;
    if (this.mode === 'analysis') this.exitAnalysis(false);
    if (this.mode === 'build') this.exitBuild();
    if (this.mode === 'terrain') this.exitTerrain();
    this.draggedTree = null;
    this.mode = 'terminal';
    this.ui.openTerminal(this.state);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  closeTerminal() {
    if (this.mode !== 'terminal') return;
    this.ui.closeTerminal();
    this.mode = 'third';
    this.requestLock();
  }

  toggleBuild() {
    if (this.mode === 'build') {
      this.exitBuild();
      return;
    }
    if (this.mode === 'terrain') this.exitTerrain();
    if (this.mode !== 'third') return;
    this.mode = 'build';
    this.ui.showBuild(this.buildType, this.state);
    this.requestLock();
  }

  exitBuild() {
    this.world.clearBuildGhost();
    this.buildSnapshot = null;
    this.buildContinuation = null;
    this.ui.hideBuild();
    if (this.mode === 'build') this.mode = 'third';
  }

  selectBuild(type) {
    if (type === 'cable' && !this.state.cableKit) {
      this.audio.error();
      this.ui.toast('Seilbahn-Kit fehlt', 'Schalte es ab Botanik Stufe 4 im Terminal frei.', 'danger');
      return;
    }
    this.buildType = type;
    this.buildContinuation = null;
    this.buildRotation = 0;
    this.ui.selectBuildOption(type);
    this.world.clearBuildGhost();
  }

  rotateBuild() {
    this.buildRotation = (this.buildRotation + Math.PI / 4) % (Math.PI * 2);
    this.world.clearBuildGhost();
    this.audio.tick();
  }

  updateBuild() {
    const forward = this.player.getForward();
    const start = this.player.position.clone().addScaledVector(forward, 4);
    let angle = this.player.yaw + this.buildRotation;
    let snapped = false;
    if (this.buildContinuation && distance2D(this.player.position, this.buildContinuation.point) < 14) {
      start.copy(this.buildContinuation.point);
      angle = Math.atan2(this.buildContinuation.direction.x, this.buildContinuation.direction.z) + this.buildRotation;
      snapped = true;
    } else {
      this.buildContinuation = null;
      const snap = findEndpointSnap(start, this.segments);
      if (snap) {
        start.copy(snap.point);
        snapped = true;
      }
    }
    start.y = this.world.terrain.heightAt(start.x, start.z) + 0.25;
    const direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const end = start.clone().addScaledVector(direction, 6);
    end.y = this.world.terrain.heightAt(end.x, end.z) + 0.25;
    const cost = BUILD_COSTS[this.buildType];
    const valid = this.state.credits >= cost && Math.abs(start.x) < 82 && Math.abs(start.z) < 82 && Math.abs(end.x) < 82 && Math.abs(end.z) < 82 && distance2D(start, this.world.capsulePosition) > 2.4;
    this.buildSnapshot = { type: this.buildType, start, end, valid, snapped };
    this.world.showBuildGhost(this.buildType, start, end, valid);
  }

  placeSegment() {
    this.updateBuild();
    const snapshot = this.buildSnapshot;
    const cost = BUILD_COSTS[snapshot.type];
    if (!snapshot.valid) {
      this.audio.error();
      this.ui.toast('Segment blockiert', this.state.credits < cost ? `${cost - this.state.credits} Credits fehlen.` : 'Die Vorschau liegt außerhalb des baubaren Gebiets oder zu nah an der Kapsel.', 'danger');
      return;
    }
    this.state.credits -= cost;
    const segment = {
      id: `segment-${this.nextSegmentId++}`,
      type: snapshot.type,
      start: snapshot.start.clone(),
      end: snapshot.end.clone()
    };
    this.segments.push(segment);
    this.world.addSegment(segment);
    this.stats.built = true;
    this.audio.build();
    this.world.spawnParticles(segment.start.clone().lerp(segment.end, 0.5), 0xd7b47a, 12);
    this.ui.updateState(this.state);
    this.buildContinuation = { point: segment.end.clone(), direction: segment.end.clone().sub(segment.start).normalize() };
    this.buildRotation = 0;
    this.world.clearBuildGhost();
    if (this.segments.length === 1) this.ui.toast('Erstes Logistik-Segment gebaut', 'Weitere Segmente setzen direkt am Endpunkt an. R rotiert, X baut den nächsten Abschnitt zurück.', 'amber', 5000);
  }

  dismantleSegment() {
    let closest = null;
    let closestDistance = 4.5;
    for (const segment of this.segments) {
      const result = closestPointOnSegment(this.player.position, segment);
      if (result.distance < closestDistance) {
        closest = segment;
        closestDistance = result.distance;
      }
    }
    if (!closest) {
      this.ui.toast('Kein Segment in Reichweite', 'Gehe näher an eine Rutsche oder Seilbahn.');
      return;
    }
    this.state.credits += BUILD_COSTS[closest.type];
    this.segments = this.segments.filter((segment) => segment.id !== closest.id);
    this.world.removeSegment(closest.id);
    this.buildContinuation = null;
    this.world.clearBuildGhost();
    this.audio.build();
    this.ui.updateState(this.state);
    this.ui.toast('Segment vollständig zurückgebaut', `${BUILD_COSTS[closest.type]} Credits zurückerstattet.`);
  }

  toggleTerrain() {
    if (this.mode === 'terrain') {
      this.exitTerrain();
      return;
    }
    if (this.mode === 'build') this.exitBuild();
    if (this.mode !== 'third') return;
    this.mode = 'terrain';
    this.ui.showTerrain(this.terrainType);
    this.requestLock();
  }

  exitTerrain() {
    this.world.clearTerrainGhost();
    this.terrainSnapshot = null;
    this.ui.hideBuild();
    if (this.mode === 'terrain') this.mode = 'third';
  }

  selectTerrain(type) {
    this.terrainType = type;
    this.ui.selectTerrainOption(type);
  }

  updateTerrain() {
    const forward = this.player.getForward();
    const position = this.player.position.clone().addScaledVector(forward, 5);
    const valid = this.state.credits >= BUILD_COSTS.terrain && Math.abs(position.x) < 80 && Math.abs(position.z) < 80;
    this.terrainSnapshot = { position, type: this.terrainType, valid };
    this.world.showTerrainGhost(position, valid);
  }

  applyTerrainModification() {
    this.updateTerrain();
    const snapshot = this.terrainSnapshot;
    if (!snapshot.valid) {
      this.audio.error();
      this.ui.toast('Terrain-Eingriff nicht möglich', 'Credits oder baubarer Abstand fehlen.', 'danger');
      return;
    }
    this.state.credits -= BUILD_COSTS.terrain;
    this.world.terrain.addModification(snapshot.position.x, snapshot.position.z, snapshot.type);
    this.world.spawnParticles(snapshot.position, 0x8a7654, 18);
    this.stats.built = true;
    this.audio.build();
    this.ui.updateState(this.state);
  }

  getObjective() {
    if (!this.stats.scanned) return { step: 'Erster Aufbruch', title: 'Den Wald lesen', text: 'Wähle den Scanner und pinge mit LMB oder RMB einen Baum an.' };
    if (!this.stats.felled) return { step: 'Holz & Zeitzeuge', title: 'Den ersten Stamm fällen', text: 'Wähle mit 2 die Säge, gehe nah heran und triff das grüne Timing-Fenster.' };
    if (!this.stats.decided) return { step: 'Moment of Truth', title: 'Lesen, dann entscheiden', text: 'Scanne den Stumpf. Mit der Säge am Stamm wählst du Hackgut oder Chronik-Block.' };
    if (!this.stats.delivered) return { step: 'Transport & Logistik', title: 'Zur Kapsel bringen', text: 'Drücke F zum Schleppen. Mit B baust du Rutschen; T formt Rampen und Gräben.' };
    if (this.state.capsule.length > 0) return { step: 'Zahltag', title: 'Die Kapsel auswerten', text: 'Öffne mit Tab das Terminal und starte die Kapsel für Credits, Botanik und Funde.' };
    if (!this.state.ringCounter) return { step: 'Erste Forschung', title: 'Ring-Zähler freischalten', text: 'Sammle 15 Botanik-XP und 50 Credits. Die Freischaltung sitzt im Terminal unter Übersicht.' };
    if (!this.stats.analyzed) return { step: 'Scan-Stufe 2', title: 'Die alten Ringe lesen', text: 'Der alte Pioneer nahe der Lichtung trägt Brand-, Sturm- und Frostspuren. Markiere sie am Querschnitt.' };
    if (this.state.sawLevel < 2) return { step: 'Werkzeug-Progression', title: 'Säge Stufe 2 erforschen', text: 'Liefer weitere Stämme für 40 Botanik-XP und 120 Credits. Dann fallen Eiche und Zeder.' };
    if (!this.stats.built) return { step: 'Eigene Logistik', title: 'Eine Rutsche planen', text: 'Drücke B, richte die grüne Vorschau aus und baue mit LMB. R rotiert, X baut zurück.' };
    if (!this.state.cableKit) return { step: 'Nächstes Tal', title: 'Die Schlucht überbrücken', text: 'Erreiche Botanik Stufe 4 und schalte das Seilbahn-Kit für 90 Credits frei.' };
    return { step: 'Freies Pacing', title: 'Die zweite Ernte optimieren', text: 'Verbinde Rutschen und Seilbahnen, vervollständige die Chronik und sichere alte Blöcke schonend.' };
  }

  frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.elapsed += dt;
    if (!MOVE_MODES.has(this.mode)) this.player.stop();
    if (MOVE_MODES.has(this.mode)) {
      const dragMass = this.draggedTree?.cargo.mass ?? 0;
      this.player.update(dt, this.keys, dragMass, true);
      this.player.updateCamera(dt);
      this.updateFallings(dt);
      this.updateDragging(dt);
      this.updateCargoPhysics(dt);
      if (this.mode === 'build') this.updateBuild();
      if (this.mode === 'terrain') this.updateTerrain();
    } else if (this.mode === 'minigame') {
      this.updateMinigame(dt);
      this.player.updateCamera(dt);
    }
    if (this.scanHideAt && this.elapsed > this.scanHideAt && this.mode !== 'analysis') {
      this.ui.hideScan();
      this.scanHideAt = null;
    }
    this.promptAccumulator += dt;
    if (this.promptAccumulator > 0.08) {
      this.promptAccumulator = 0;
      this.updateTargetAndPrompt();
    }
    this.objectiveAccumulator += dt;
    if (this.objectiveAccumulator > 0.5) {
      this.objectiveAccumulator = 0;
      this.ui.setObjective(this.getObjective());
    }
    this.world.update(dt, this.elapsed);
    this.world.render();
    requestAnimationFrame(this.frame);
  }
}
