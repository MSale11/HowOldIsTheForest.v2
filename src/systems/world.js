import * as THREE from 'three';
import { ANOMALIES, SPECIES } from '../domain/content.js';
import { createRng, randomRange } from '../domain/rng.js';
import { Terrain } from './terrain.js';
import { ASSET_ANOMALIES, ASSET_SPECIES } from './assets.js';

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

function standardMaterial(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, flatShading: true, ...options });
}

function disposeGroup(group) {
  group.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) material.dispose();
    }
  });
}

export class ForestWorld {
  constructor(canvas, trees, assets = null) {
    this.canvas = canvas;
    this.assets = assets;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x91ae9c);
    this.scene.fog = new THREE.Fog(0x91ae9c, 58, 165);
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 350);
    this.scene.add(this.camera);
    this.terrain = new Terrain(this.scene);
    this.treeViews = new Map();
    this.effects = [];
    this.segments = new Map();
    this.ghost = null;
    this.ghostSignature = '';
    this.terrainGhost = null;
    this.capsulePulse = 0;
    this.cableHeight = assets?.hasModel('seilbahn_anker') ? 6.1 : 4.55;
    this.raycaster = new THREE.Raycaster();
    this.setupLights();
    this.createScenery();
    this.createCamp();
    for (const tree of trees) this.createTree(tree);
    this.createTargetMarker();
    this.resize();
  }

  setupLights() {
    const hemisphere = new THREE.HemisphereLight(0xd9eee1, 0x26372a, 2.25);
    this.scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xffe2ac, 3.1);
    sun.position.set(-38, 58, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -48;
    sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 48;
    sun.shadow.camera.bottom = -48;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    sun.shadow.bias = -0.00035;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0x8fb7c2, 0.55);
    fill.position.set(35, 20, -40);
    this.scene.add(fill);
  }

  createScenery() {
    const rng = createRng('forest-scenery');
    const grassGeometry = new THREE.ConeGeometry(0.16, 0.85, 4);
    const grassMaterial = standardMaterial(0x668d55);
    const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, 260);
    const dummy = new THREE.Object3D();
    for (let index = 0; index < 260; index += 1) {
      let x = randomRange(rng, -80, 80);
      let z = randomRange(rng, -80, 80);
      if (Math.hypot(x, z) < 11) x += 15;
      const scale = randomRange(rng, 0.55, 1.4);
      dummy.position.set(x, this.terrain.heightAt(x, z) + 0.35 * scale, z);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.y = randomRange(rng, 0, Math.PI * 2);
      dummy.updateMatrix();
      grass.setMatrixAt(index, dummy.matrix);
    }
    grass.receiveShadow = true;
    this.scene.add(grass);

    const rockGeometry = new THREE.DodecahedronGeometry(0.75, 0);
    const rockMaterial = standardMaterial(0x68776a);
    const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 58);
    for (let index = 0; index < 58; index += 1) {
      const x = randomRange(rng, -82, 82);
      const z = randomRange(rng, -82, 82);
      const scale = randomRange(rng, 0.45, 1.8);
      dummy.position.set(x, this.terrain.heightAt(x, z) + 0.25, z);
      dummy.scale.set(scale, scale * 0.7, scale);
      dummy.rotation.set(randomRange(rng, 0, 1), randomRange(rng, 0, Math.PI), 0);
      dummy.updateMatrix();
      rocks.setMatrixAt(index, dummy.matrix);
    }
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    this.scene.add(rocks);

    if (this.assets?.hasModel('stein')) {
      rocks.visible = false;
      for (let index = 0; index < 28; index += 1) {
        const x = randomRange(rng, -82, 82);
        const z = randomRange(rng, -82, 82);
        const scale = randomRange(rng, 0.45, 1.65);
        const model = this.assets.create('stein', { scale, rotationY: randomRange(rng, 0, Math.PI * 2), castShadow: false });
        model.position.set(x, this.terrain.heightAt(x, z), z);
        this.scene.add(model);
      }
    }
    for (let index = 0; index < 30; index += 1) {
      const x = randomRange(rng, -78, 78);
      const z = randomRange(rng, -78, 78);
      if (Math.hypot(x, z) < 12) continue;
      const model = this.assets?.create('busch', { scale: randomRange(rng, 0.65, 1.5), rotationY: randomRange(rng, 0, Math.PI * 2), castShadow: false });
      if (!model) break;
      model.position.set(x, this.terrain.heightAt(x, z), z);
      this.scene.add(model);
    }

    const mountainMaterial = standardMaterial(0x526f60);
    for (let index = 0; index < 22; index += 1) {
      const angle = index / 22 * Math.PI * 2;
      const radius = randomRange(rng, 100, 135);
      const height = randomRange(rng, 20, 48);
      const mountain = new THREE.Mesh(new THREE.ConeGeometry(randomRange(rng, 14, 26), height, 6), mountainMaterial);
      mountain.position.set(Math.cos(angle) * radius, height * 0.35 - 5, Math.sin(angle) * radius);
      mountain.rotation.y = randomRange(rng, 0, Math.PI);
      this.scene.add(mountain);
    }
  }

  createCamp() {
    this.camp = new THREE.Group();
    this.scene.add(this.camp);
    const capsuleY = this.terrain.heightAt(0, -4);
    this.capsulePosition = new THREE.Vector3(0, capsuleY, -4);
    this.consolePosition = new THREE.Vector3(-4, this.terrain.heightAt(-4, 2), 2);
    const capsule = new THREE.Group();
    capsule.position.copy(this.capsulePosition);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.5, 0.85, 10), standardMaterial(0x6e7c70, { metalness: 0.35, roughness: 0.55 }));
    base.position.y = 0.45;
    base.castShadow = true;
    capsule.add(base);
    this.capsuleLid = new THREE.Mesh(new THREE.SphereGeometry(2.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), standardMaterial(0xd7d0b7, { metalness: 0.25, roughness: 0.5 }));
    this.capsuleLid.position.y = 0.85;
    this.capsuleLid.castShadow = true;
    capsule.add(this.capsuleLid);
    this.capsuleLidBaseY = this.capsuleLid.position.y;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.65, 0.18), standardMaterial(0x31473d, { metalness: 0.4 }));
    door.position.set(0, 1.25, 2.55);
    capsule.add(door);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.42), new THREE.MeshBasicMaterial({ color: 0xe7b75d }));
    screen.position.set(0, 1.55, 2.66);
    capsule.add(screen);
    for (let index = 0; index < 8; index += 1) {
      const angle = index / 8 * Math.PI * 2;
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd77e }));
      light.position.set(Math.cos(angle) * 3.25, 0.18, Math.sin(angle) * 3.25);
      capsule.add(light);
    }
    const capsuleModel = this.assets?.create('kapsel', { height: 4.8 });
    if (capsuleModel) {
      for (const child of capsule.children) child.visible = false;
      capsule.add(capsuleModel);
      this.capsuleLid = new THREE.Group();
      this.capsuleLid.position.y = 4.35;
      const statusLight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd77e }));
      this.capsuleLid.add(statusLight);
      capsule.add(this.capsuleLid);
      this.capsuleLidBaseY = this.capsuleLid.position.y;
    }
    this.camp.add(capsule);
    this.capsule = capsule;

    const crane = new THREE.Group();
    crane.position.set(5.5, this.terrain.heightAt(5.5, -5), -5);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 6.5, 6), standardMaterial(0xd39a4f, { metalness: 0.35 }));
    tower.position.y = 3.25;
    tower.castShadow = true;
    crane.add(tower);
    this.craneArm = new THREE.Group();
    this.craneArm.position.y = 6.4;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.22, 0.28), standardMaterial(0xe0ad5f, { metalness: 0.35 }));
    arm.position.x = -2.4;
    this.craneArm.add(arm);
    const cableGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.8, 0, 0), new THREE.Vector3(-4.8, -3.4, 0)]);
    this.craneArm.add(new THREE.Line(cableGeometry, new THREE.LineBasicMaterial({ color: 0x2d342f })));
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 5, 10, Math.PI * 1.5), standardMaterial(0x3d453e, { metalness: 0.6 }));
    hook.position.set(-4.8, -3.45, 0);
    this.craneArm.add(hook);
    crane.add(this.craneArm);
    this.camp.add(crane);

    const consoleGroup = new THREE.Group();
    consoleGroup.position.copy(this.consolePosition);
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.25, 0.7), standardMaterial(0x405349, { metalness: 0.25 }));
    pedestal.position.y = 0.62;
    consoleGroup.add(pedestal);
    const terminalScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.48), new THREE.MeshBasicMaterial({ color: 0x8fd3b0, side: THREE.DoubleSide }));
    terminalScreen.position.set(0, 1.25, 0.05);
    terminalScreen.rotation.x = -0.35;
    consoleGroup.add(terminalScreen);
    const terminalModel = this.assets?.create('terminal', { height: 1.8 });
    if (terminalModel) {
      for (const child of consoleGroup.children) child.visible = false;
      consoleGroup.add(terminalModel);
    }
    this.camp.add(consoleGroup);

    const workbench = new THREE.Group();
    workbench.position.set(-7, this.terrain.heightAt(-7, -6), -6);
    const table = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.5), standardMaterial(0x72513a));
    table.position.y = 1;
    workbench.add(table);
    for (const x of [-1.25, 1.25]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1, 0.18), standardMaterial(0x4c4135));
      leg.position.set(x, 0.5, 0);
      workbench.add(leg);
    }
    this.stageTwoBlade = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 6, 20), standardMaterial(0x8d9a8f, { metalness: 0.65 }));
    this.stageTwoBlade.position.set(0, 1.55, 0);
    workbench.add(this.stageTwoBlade);
    const workbenchModel = this.assets?.create('schneidetisch', { height: 2.1 });
    if (workbenchModel) {
      for (const child of workbench.children) child.visible = false;
      workbench.add(workbenchModel);
      this.stageTwoBlade = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 6, 20), standardMaterial(0x8d9a8f, { metalness: 0.65 }));
      this.stageTwoBlade.position.set(0, 2.15, 0);
      workbench.add(this.stageTwoBlade);
    }
    this.camp.add(workbench);

    const railModel = this.assets?.create('schiene_segment', { scaleVector: new THREE.Vector3(1, 1, 1.2) });
    if (railModel) {
      for (let index = 0; index < 4; index += 1) {
        const segment = index === 0 ? railModel : this.assets.create('schiene_segment', { scaleVector: new THREE.Vector3(1, 1, 1.2) });
        const z = -6 + index * 4;
        segment.position.set(8.8, this.terrain.heightAt(8.8, z) + 0.05, z);
        this.camp.add(segment);
      }
    } else {
      const railMaterial = standardMaterial(0x59645c, { metalness: 0.55 });
      for (const x of [8.2, 9.4]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 14), railMaterial);
        rail.position.set(x, this.terrain.heightAt(x, 0) + 0.15, 0);
        this.camp.add(rail);
      }
      for (let index = 0; index < 8; index += 1) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 0.25), standardMaterial(0x5d4634));
        tie.position.set(8.8, this.terrain.heightAt(8.8, -6 + index * 1.7) + 0.08, -6 + index * 1.7);
        this.camp.add(tie);
      }
    }
    const storage = this.assets?.create('lager', { width: 4, rotationY: 0.15 });
    if (storage) {
      storage.position.set(-1.5, this.terrain.heightAt(-1.5, 6), 6);
      this.camp.add(storage);
    } else {
      for (let index = 0; index < 4; index += 1) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), standardMaterial(0x8a6844));
        crate.position.set(-3 + index * 1.25, this.terrain.heightAt(-3 + index * 1.25, 6) + 0.55, 6);
        crate.rotation.y = index * 0.17;
        crate.castShadow = true;
        this.camp.add(crate);
      }
    }
  }

  createTargetMarker() {
    this.targetMarker = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.08, 40), new THREE.MeshBasicMaterial({ color: 0xe7b75d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    this.targetMarker.rotation.x = -Math.PI / 2;
    this.targetMarker.visible = false;
    this.scene.add(this.targetMarker);
  }

  createRingTexture(tree) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    const center = 256;
    const maxRadius = 232;
    const rng = createRng(`${tree.id}-rings`);
    const baseTexture = this.assets?.getTexture(`ring_${ASSET_SPECIES[tree.species]}`);
    if (baseTexture?.image) {
      context.drawImage(baseTexture.image, 0, 0, 512, 512);
    } else {
      const baseColors = { pioneer: '#c99b68', oak: '#b98b5e', cedar: '#d2a06a', mammoth: '#a87e55' };
      const gradient = context.createRadialGradient(center, center, 8, center, center, maxRadius);
      gradient.addColorStop(0, '#e0b77d');
      gradient.addColorStop(1, baseColors[tree.species]);
      context.fillStyle = gradient;
      context.fillRect(0, 0, 512, 512);
      const ringCount = Math.min(170, Math.max(35, Math.round(tree.age * 0.55)));
      for (let index = 1; index <= ringCount; index += 1) {
        const radius = index / ringCount * maxRadius;
        context.beginPath();
        context.strokeStyle = index % 3 === 0 ? 'rgba(83,52,32,0.52)' : 'rgba(108,67,38,0.32)';
        context.lineWidth = randomRange(rng, 0.7, 2.1);
        context.arc(center + Math.sin(index * 0.7) * 1.8, center + Math.cos(index * 0.43) * 1.5, radius, 0, Math.PI * 2);
        context.stroke();
      }
      context.strokeStyle = 'rgba(74,48,34,0.72)';
      context.lineWidth = 2;
      for (const radius of [13, 20, 28]) {
        context.beginPath();
        context.arc(center, center, radius, 0, Math.PI * 2);
        context.stroke();
      }
    }
    for (const anomaly of tree.anomaliesRevealed ? tree.anomalies : []) {
      const radius = anomaly.radius * maxRadius;
      const x = center + Math.cos(anomaly.angle) * radius;
      const y = center - Math.sin(anomaly.angle) * radius;
      const definition = ANOMALIES[anomaly.type];
      if (anomaly.type === 'amber') {
        context.shadowColor = '#ffc85a';
        context.shadowBlur = 14;
        context.fillStyle = '#f3b83f';
        for (const [offsetX, offsetY, size] of [[0, 0, 10], [13, 5, 6], [-9, 8, 5]]) {
          context.beginPath();
          context.arc(x + offsetX, y + offsetY, size, 0, Math.PI * 2);
          context.fill();
        }
        context.shadowBlur = 0;
      } else {
        context.beginPath();
        context.strokeStyle = definition.color;
        context.lineWidth = anomaly.type === 'brand' ? 15 : anomaly.type === 'storm' ? 10 : 5;
        context.arc(center, center, radius, -anomaly.angle - 0.24, -anomaly.angle + 0.24);
        context.stroke();
        if (anomaly.type === 'brand') {
          context.lineWidth = 7;
          context.beginPath();
          context.moveTo(x - Math.cos(anomaly.angle) * 22, y + Math.sin(anomaly.angle) * 22);
          context.lineTo(x + Math.cos(anomaly.angle) * 22, y - Math.sin(anomaly.angle) * 22);
          context.stroke();
        }
      }
      if (anomaly.marked) {
        context.beginPath();
        context.strokeStyle = '#fff0b0';
        context.lineWidth = 3;
        context.arc(x, y, 18, 0, Math.PI * 2);
        context.stroke();
      }
    }
    context.beginPath();
    context.strokeStyle = '#5c3d2b';
    context.lineWidth = 18;
    context.arc(center, center, maxRadius + 5, 0, Math.PI * 2);
    context.stroke();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  updateRingTexture(tree) {
    const view = this.treeViews.get(tree.id);
    const previous = view.crossSection.material.map;
    view.crossSection.material.map = this.createRingTexture(tree);
    view.crossSection.material.needsUpdate = true;
    if (view.log) {
      const materials = Array.isArray(view.log.material) ? view.log.material : [view.log.material];
      for (const material of materials) {
        if (material.map === previous) {
          material.map = view.crossSection.material.map;
          material.needsUpdate = true;
        }
      }
    }
    previous?.dispose();
  }

  createTree(tree) {
    const definition = SPECIES[tree.species];
    const baseY = this.terrain.heightAt(tree.x, tree.z);
    const basePosition = new THREE.Vector3(tree.x, baseY, tree.z);
    const standing = new THREE.Group();
    standing.position.copy(basePosition);
    const barkMaterial = standardMaterial(definition.trunkColor);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(tree.radius * 0.7, tree.radius, tree.height, tree.species === 'mammoth' ? 12 : 8), barkMaterial);
    trunk.position.y = tree.height / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    trunk.userData.treeId = tree.id;
    standing.add(trunk);
    const crown = new THREE.Group();
    const leafMaterial = standardMaterial(definition.leafColor);
    const accentMaterial = standardMaterial(definition.accentColor);
    if (tree.species === 'pioneer' || tree.species === 'cedar') {
      const tiers = tree.species === 'cedar' ? 4 : 3;
      for (let index = 0; index < tiers; index += 1) {
        const fraction = index / tiers;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(tree.height * (0.23 - fraction * 0.09), tree.height * 0.42, 7), index === tiers - 1 && tree.species === 'cedar' ? accentMaterial : leafMaterial);
        cone.position.y = tree.height * (0.58 + fraction * 0.17);
        cone.rotation.y = index * 0.7;
        cone.castShadow = true;
        cone.userData.treeId = tree.id;
        crown.add(cone);
      }
    } else {
      const crowns = tree.species === 'mammoth' ? 8 : 5;
      for (let index = 0; index < crowns; index += 1) {
        const angle = index / crowns * Math.PI * 2;
        const radius = tree.height * (tree.species === 'mammoth' ? 0.2 : 0.22);
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), index === 0 ? accentMaterial : leafMaterial);
        leaf.position.set(Math.cos(angle) * radius * 0.65, tree.height * (0.78 + (index % 3) * 0.08), Math.sin(angle) * radius * 0.65);
        leaf.castShadow = true;
        leaf.userData.treeId = tree.id;
        crown.add(leaf);
      }
    }
    standing.add(crown);
    if (tree.species === 'cedar') {
      for (let index = 0; index < 3; index += 1) {
        const resin = new THREE.Mesh(new THREE.SphereGeometry(tree.radius * 0.18, 6, 4), new THREE.MeshStandardMaterial({ color: 0xe0a34f, emissive: 0x6b3908, emissiveIntensity: 0.35, roughness: 0.35 }));
        resin.position.set(tree.radius * 0.75, tree.height * (0.25 + index * 0.17), 0);
        standing.add(resin);
      }
    }
    let activeCrown = crown;
    const assetName = ASSET_SPECIES[tree.species];
    const [minimumAge, maximumAge] = definition.ageRange;
    const variant = tree.age >= (minimumAge + maximumAge) / 2 ? 'alt' : 'jung';
    const treeModel = this.assets?.create(`${assetName}_${variant}`, { height: tree.height, rotationY: (tree.x + tree.z) * 0.17 });
    if (treeModel) {
      for (const child of standing.children) child.visible = false;
      standing.add(treeModel);
      activeCrown = treeModel;
      treeModel.traverse((child) => {
        child.userData.treeId = tree.id;
      });
    }
    this.scene.add(standing);

    const stump = new THREE.Group();
    stump.position.copy(basePosition);
    const stumpMesh = new THREE.Mesh(new THREE.CylinderGeometry(tree.radius * 0.96, tree.radius * 1.08, 0.55, 12), barkMaterial);
    stumpMesh.position.y = 0.275;
    stumpMesh.castShadow = true;
    stumpMesh.userData.treeId = tree.id;
    stump.add(stumpMesh);
    let stumpTopY = 0.56;
    const anomalyVariant = tree.anomalies.length === 1 ? `_${ASSET_ANOMALIES[tree.anomalies[0].type]}` : '';
    const stumpModel = this.assets?.create(`stumpf_${assetName}${anomalyVariant}`, { width: tree.radius * 2 });
    if (stumpModel) {
      stumpMesh.visible = false;
      stump.add(stumpModel);
      stumpTopY = stumpModel.userData.assetSize.y + 0.02;
    }
    const ringTexture = this.createRingTexture(tree);
    const crossSection = new THREE.Mesh(new THREE.CircleGeometry(tree.radius, 64), new THREE.MeshBasicMaterial({ map: ringTexture, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    crossSection.rotation.x = -Math.PI / 2;
    crossSection.position.y = stumpTopY;
    crossSection.userData.treeId = tree.id;
    stump.add(crossSection);
    stump.visible = false;
    this.scene.add(stump);
    this.treeViews.set(tree.id, { standing, stump, crossSection, crown: activeCrown, basePosition, barkMaterial, stumpTopY, assetModel: treeModel ?? null, stumpModel: stumpModel ?? null, log: null, cargoGroup: null, logLength: 0 });
  }

  setTarget(tree, valid = true) {
    if (!tree) {
      this.targetMarker.visible = false;
      return;
    }
    const view = this.treeViews.get(tree.id);
    this.targetMarker.visible = true;
    this.targetMarker.position.copy(view.basePosition);
    this.targetMarker.position.y += 0.12;
    const scale = Math.max(1.2, tree.radius * 1.65);
    this.targetBaseScale = scale;
    this.targetMarker.scale.setScalar(scale);
    this.targetMarker.material.color.set(valid ? 0xe7b75d : 0xdf8b74);
  }

  setTreeWobble(tree, amount, time) {
    const view = this.treeViews.get(tree.id);
    if (view.standing.visible) view.standing.rotation.z = Math.sin(time * 24) * amount;
  }

  setTreeFallAngle(tree, direction, angle) {
    const view = this.treeViews.get(tree.id);
    const axis = UP.clone().cross(direction).normalize();
    view.standing.quaternion.setFromAxisAngle(axis, angle);
  }

  completeFelling(tree, direction) {
    const view = this.treeViews.get(tree.id);
    view.standing.visible = false;
    view.stump.visible = true;
    const length = tree.height * 0.72;
    view.logLength = length;
    const geometry = new THREE.CylinderGeometry(tree.radius * 0.82, tree.radius, length, 10, 1, false);
    const capMaterial = new THREE.MeshBasicMaterial({ map: view.crossSection.material.map });
    const log = new THREE.Mesh(geometry, [view.barkMaterial, capMaterial, capMaterial]);
    log.quaternion.setFromUnitVectors(UP, direction);
    const position = view.basePosition.clone().addScaledVector(direction, length * 0.48);
    position.y = this.terrain.heightAt(position.x, position.z) + tree.radius * 0.9;
    log.position.copy(position);
    log.castShadow = true;
    log.receiveShadow = true;
    log.userData.treeId = tree.id;
    this.scene.add(log);
    view.log = log;
  }

  getStumpPosition(tree) {
    const view = this.treeViews.get(tree.id);
    return view.basePosition.clone().add(new THREE.Vector3(0, view.stumpTopY, 0));
  }

  getCargoPosition(tree) {
    const view = this.treeViews.get(tree.id);
    const object = view.cargoGroup ?? view.log;
    return object ? object.position.clone() : view.basePosition.clone();
  }

  setCargoTransform(tree, position, quaternion = null) {
    const view = this.treeViews.get(tree.id);
    if (!view.cargoGroup) return;
    const airborne = position.y - this.terrain.heightAt(position.x, position.z) > 3;
    view.cargoGroup.position.copy(position);
    if (airborne && view.cableCabin) view.cargoGroup.position.y -= 1.15;
    if (quaternion) view.cargoGroup.quaternion.copy(quaternion);
    if (view.cableCabin) {
      view.cableCabin.visible = airborne;
      view.cableCabin.position.copy(position);
      view.cableCabin.position.y -= view.cableCabin.userData.assetSize.y;
    }
  }

  applyDecision(tree, decision) {
    const view = this.treeViews.get(tree.id);
    if (view.cargoGroup) this.scene.remove(view.cargoGroup);
    if (view.cableCabin) this.scene.remove(view.cableCabin);
    const cableCabin = this.assets?.create('seilbahn_kafig', { scale: 0.5 }) ?? null;
    if (cableCabin) {
      cableCabin.visible = false;
      this.scene.add(cableCabin);
    }
    view.cableCabin = cableCabin;
    const group = new THREE.Group();
    group.position.copy(view.log.position);
    group.quaternion.copy(view.log.quaternion);
    if (decision === 'block') {
      const block = new THREE.Mesh(view.log.geometry, view.log.material);
      block.castShadow = true;
      group.add(block);
      const strapMaterial = standardMaterial(0xd7b65d, { metalness: 0.45 });
      for (const y of [-view.logLength * 0.28, view.logLength * 0.28]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(tree.radius * 0.93, 0.055, 5, 16), strapMaterial);
        strap.rotation.x = Math.PI / 2;
        strap.position.y = y;
        group.add(strap);
      }
    } else {
      const cutMaterial = standardMaterial(0xb98956);
      for (let index = -2; index <= 2; index += 1) {
        const piece = new THREE.Mesh(new THREE.BoxGeometry(tree.radius * 1.25, view.logLength * 0.19, tree.radius * 1.05), index % 2 === 0 ? view.barkMaterial : cutMaterial);
        piece.position.set((index % 2) * tree.radius * 0.55, index * view.logLength * 0.18, (index % 3 - 1) * tree.radius * 0.25);
        piece.rotation.y = index * 0.28;
        piece.castShadow = true;
        group.add(piece);
      }
    }
    view.log.visible = false;
    view.cargoGroup = group;
    this.scene.add(group);
  }

  removeCargo(tree) {
    const view = this.treeViews.get(tree.id);
    if (!view.cargoGroup) return;
    const position = view.cargoGroup.position.clone();
    this.scene.remove(view.cargoGroup);
    view.cargoGroup.visible = false;
    if (view.cableCabin) {
      this.scene.remove(view.cableCabin);
      view.cableCabin.visible = false;
    }
    this.spawnParticles(position, 0xe7b75d, 18);
  }

  createSegmentMesh(type, start, end, ghost = false, valid = true) {
    const group = new THREE.Group();
    const direction = end.clone().sub(start);
    const length = direction.length();
    if (type === 'chute') {
      group.position.copy(start).add(end).multiplyScalar(0.5);
      group.quaternion.setFromUnitVectors(FORWARD, direction.clone().normalize());
      const chuteModel = this.assets?.create('rutsche_segment', { scaleVector: new THREE.Vector3(0.75, 1, length / 4) });
      if (chuteModel) {
        group.add(chuteModel);
      } else {
        const wood = standardMaterial(0x8b6543);
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.16, length), wood);
        base.castShadow = true;
        base.receiveShadow = true;
        group.add(base);
        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, length), standardMaterial(0xa47a4e));
          rail.position.set(side * 1.08, 0.3, 0);
          rail.castShadow = true;
          group.add(rail);
        }
        for (const z of [-length * 0.35, length * 0.35]) {
          const support = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.25, 5), standardMaterial(0x5c4634));
          support.position.set(0, -0.62, z);
          group.add(support);
        }
      }
    } else {
      const towerMaterial = standardMaterial(0x6c7468, { metalness: 0.45 });
      for (const point of [start, end]) {
        const anchor = this.assets?.create('seilbahn_anker', { height: this.cableHeight + 0.4 });
        if (anchor) {
          anchor.position.copy(point);
          group.add(anchor);
        } else {
          const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 4.8, 6), towerMaterial);
          tower.position.copy(point).add(new THREE.Vector3(0, 2.4, 0));
          tower.castShadow = true;
          group.add(tower);
          const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.18), towerMaterial);
          crossbar.position.copy(point).add(new THREE.Vector3(0, this.cableHeight, 0));
          group.add(crossbar);
        }
      }
      const cablePoints = [start.clone().add(new THREE.Vector3(0, this.cableHeight, 0)), end.clone().add(new THREE.Vector3(0, this.cableHeight, 0))];
      const cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints(cablePoints), new THREE.LineBasicMaterial({ color: 0x303a34 }));
      group.add(cable);
      const cabin = this.assets?.create('seilbahn_kafig', { scale: 0.65 });
      const carriage = cabin ?? new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.35, 0.8), standardMaterial(0xd5a34f, { metalness: 0.35 }));
      carriage.position.copy(cablePoints[0]);
      if (cabin) carriage.position.y -= cabin.userData.assetSize.y;
      group.add(carriage);
    }
    if (ghost) {
      group.traverse((child) => {
        if (!child.material) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        const clones = materials.map((material) => {
          const clone = material.clone();
          clone.transparent = true;
          clone.opacity = 0.42;
          clone.depthWrite = false;
          if (clone.color) clone.color.set(valid ? 0x79d88a : 0xe46f61);
          return clone;
        });
        child.material = Array.isArray(child.material) ? clones : clones[0];
      });
    }
    return group;
  }

  showBuildGhost(type, start, end, valid) {
    const signature = [type, valid, ...start.toArray(), ...end.toArray()].map((value) => typeof value === 'number' ? value.toFixed(2) : value).join('|');
    if (signature === this.ghostSignature) return;
    this.clearBuildGhost();
    this.ghostSignature = signature;
    this.ghost = this.createSegmentMesh(type, start, end, true, valid);
    this.scene.add(this.ghost);
  }

  clearBuildGhost() {
    if (this.ghost) {
      this.scene.remove(this.ghost);
      disposeGroup(this.ghost);
      this.ghost = null;
    }
    this.ghostSignature = '';
  }

  addSegment(segment) {
    const mesh = this.createSegmentMesh(segment.type, segment.start, segment.end);
    this.scene.add(mesh);
    this.segments.set(segment.id, mesh);
  }

  removeSegment(segmentId) {
    const mesh = this.segments.get(segmentId);
    if (!mesh) return;
    this.scene.remove(mesh);
    disposeGroup(mesh);
    this.segments.delete(segmentId);
  }

  getTransportPosition(segment, t) {
    const position = segment.start.clone().lerp(segment.end, THREE.MathUtils.clamp(t, 0, 1));
    position.y += segment.type === 'cable' ? this.cableHeight : 0.55;
    return position;
  }

  showTerrainGhost(position, valid) {
    if (!this.terrainGhost) {
      this.terrainGhost = new THREE.Mesh(new THREE.RingGeometry(4.25, 4.5, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }));
      this.terrainGhost.rotation.x = -Math.PI / 2;
      this.scene.add(this.terrainGhost);
    }
    this.terrainGhost.visible = true;
    this.terrainGhost.position.copy(position);
    this.terrainGhost.position.y = this.terrain.heightAt(position.x, position.z) + 0.18;
    this.terrainGhost.material.color.set(valid ? 0x79d88a : 0xe46f61);
  }

  clearTerrainGhost() {
    if (this.terrainGhost) this.terrainGhost.visible = false;
  }

  getCrossSectionPoint(tree, ndc) {
    const view = this.treeViews.get(tree.id);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(view.crossSection, false);
    if (hits.length === 0) return null;
    const local = view.crossSection.worldToLocal(hits[0].point.clone());
    const radius = tree.radius;
    const point = { x: local.x / radius, y: local.y / radius };
    if (Math.hypot(point.x, point.y) > 1.04) return null;
    return point;
  }

  setAnalysisTool(visible) {
    if (visible && !this.analysisTool) {
      const tool = this.assets?.create('lupe', { scale: 0.8 });
      if (tool) {
        tool.position.set(0.35, -0.32, -0.7);
        tool.rotation.set(-0.2, 0.35, 0.1);
        tool.traverse((child) => {
          if (!child.isMesh) return;
          child.renderOrder = 999;
          child.material.depthTest = false;
          child.material.depthWrite = false;
        });
        this.camera.add(tool);
        this.analysisTool = tool;
      }
    }
    if (this.analysisTool) this.analysisTool.visible = visible;
  }

  prepareAnalysis() {
    this.setTarget(null);
    for (const effect of this.effects) {
      this.scene.remove(effect.mesh);
      effect.mesh.geometry.dispose();
      effect.mesh.material.dispose();
    }
    this.effects = [];
  }

  spawnPing(tree) {
    const view = this.treeViews.get(tree.id);
    const material = new THREE.MeshBasicMaterial({ color: 0xe7b75d, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.08, 48), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(view.basePosition).add(new THREE.Vector3(0, 0.18, 0));
    this.scene.add(mesh);
    this.effects.push({ type: 'ping', mesh, life: 0, duration: 1.25 });
  }

  spawnParticles(position, color = 0xc69a62, count = 14) {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      positions[index * 3] = position.x;
      positions[index * 3 + 1] = position.y;
      positions[index * 3 + 2] = position.z;
      velocities[index * 3] = (Math.random() - 0.5) * 4;
      velocities[index * 3 + 1] = Math.random() * 3 + 1;
      velocities[index * 3 + 2] = (Math.random() - 0.5) * 4;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    this.effects.push({ type: 'particles', mesh: points, velocities, life: 0, duration: 1.1 });
  }

  launchAnimation() {
    this.capsulePulse = 2.2;
    this.spawnParticles(this.capsulePosition.clone().add(new THREE.Vector3(0, 2, 0)), 0xe7b75d, 34);
  }

  setCampStage(stage) {
    if (stage >= 2) {
      this.stageTwoBlade.material.emissive = new THREE.Color(0x8a5a16);
      this.stageTwoBlade.material.emissiveIntensity = 0.65;
    }
  }

  update(dt, time) {
    this.terrain.update(time);
    if (this.targetMarker.visible) {
      const pulse = 1 + Math.sin(time * 4) * 0.07;
      this.targetMarker.material.opacity = 0.55 + Math.sin(time * 4) * 0.25;
      this.targetMarker.rotation.z += dt * 0.25;
      this.targetMarker.scale.setScalar(this.targetBaseScale * pulse);
    }
    for (const [index, view] of [...this.treeViews.values()].entries()) {
      if (view.standing.visible) view.crown.rotation.z = Math.sin(time * 0.65 + index) * 0.012;
    }
    this.capsulePulse = Math.max(0, this.capsulePulse - dt);
    this.craneArm.rotation.y = Math.sin(time * 0.35) * 0.12 + (this.capsulePulse > 0 ? Math.sin(time * 7) * 0.45 : 0);
    this.capsuleLid.position.y = this.capsuleLidBaseY + (this.capsulePulse > 0 ? Math.max(0, Math.sin(time * 5)) * 0.35 : 0);
    for (let index = this.effects.length - 1; index >= 0; index -= 1) {
      const effect = this.effects[index];
      effect.life += dt;
      const progress = effect.life / effect.duration;
      if (effect.type === 'ping') {
        effect.mesh.scale.setScalar(1 + progress * 9);
        effect.mesh.material.opacity = (1 - progress) * 0.85;
      } else {
        const positions = effect.mesh.geometry.attributes.position;
        for (let vertex = 0; vertex < positions.count; vertex += 1) {
          effect.velocities[vertex * 3 + 1] -= dt * 5;
          positions.setXYZ(vertex, positions.getX(vertex) + effect.velocities[vertex * 3] * dt, positions.getY(vertex) + effect.velocities[vertex * 3 + 1] * dt, positions.getZ(vertex) + effect.velocities[vertex * 3 + 2] * dt);
        }
        positions.needsUpdate = true;
        effect.mesh.material.opacity = 1 - progress;
      }
      if (effect.life >= effect.duration) {
        this.scene.remove(effect.mesh);
        effect.mesh.geometry.dispose();
        effect.mesh.material.dispose();
        this.effects.splice(index, 1);
      }
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }
}
