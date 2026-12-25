import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SPECIES } from '../domain/content.js';

export const ASSET_SPECIES = {
  pioneer: 'fichte',
  oak: 'eiche',
  cedar: 'zeder',
  mammoth: 'mammut'
};

export const ASSET_ANOMALIES = {
  brand: 'brand',
  storm: 'sturm',
  frost: 'frost',
  amber: 'bernstein'
};

const MODEL_NAMES = [
  'busch', 'eiche_alt', 'eiche_jung', 'fichte_alt', 'fichte_jung', 'kapsel', 'lager', 'lupe',
  'mammut_alt', 'mammut_jung', 'rutsche_segment', 'saege', 'scanner', 'schiene_segment',
  'schneidetisch', 'seilbahn_anker', 'seilbahn_kafig', 'stein', 'terminal', 'zeder_alt', 'zeder_jung'
];

for (const assetName of Object.values(ASSET_SPECIES)) {
  MODEL_NAMES.push(`stumpf_${assetName}`);
  for (const anomaly of Object.values(ASSET_ANOMALIES)) MODEL_NAMES.push(`stumpf_${assetName}_${anomaly}`);
}

export class AssetManager {
  constructor() {
    this.loader = new GLTFLoader();
    this.textureLoader = new THREE.TextureLoader();
    this.models = new Map();
    this.textures = new Map();
    this.failures = [];
  }

  async loadAll(onProgress = () => {}) {
    const tasks = [
      ...MODEL_NAMES.map((name) => ({ kind: 'model', name, run: () => this.loadModel(name) })),
      ...this.textureTasks()
    ];
    let completed = 0;
    await Promise.all(tasks.map(async (task) => {
      try {
        await task.run();
      } catch (error) {
        this.failures.push({ kind: task.kind, name: task.name, message: error.message });
      } finally {
        completed += 1;
        onProgress(completed, tasks.length);
      }
    }));
    return { loaded: tasks.length - this.failures.length, total: tasks.length, failures: this.failures };
  }

  textureTasks() {
    const tasks = [];
    for (const definition of Object.values(SPECIES)) {
      const assetName = ASSET_SPECIES[definition.id];
      for (const anomaly of [null, ...Object.values(ASSET_ANOMALIES)]) {
        const name = `ring_${assetName}${anomaly ? `_${anomaly}` : ''}`;
        tasks.push({ kind: 'texture', name, run: () => this.loadTexture(name, `/textures/${name}.png`) });
      }
    }
    return tasks;
  }

  async loadModel(name) {
    const gltf = await this.loader.loadAsync(`/assets/${name}.glb`);
    const scene = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(scene);
    const size = bounds.getSize(new THREE.Vector3());
    scene.userData.assetSize = size;
    scene.userData.assetMinY = bounds.min.y;
    this.models.set(name, scene);
  }

  async loadTexture(name, path) {
    const texture = await this.textureLoader.loadAsync(path);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.set(name, texture);
  }

  create(name, options = {}) {
    const source = this.models.get(name);
    if (!source) return null;
    const model = source.clone(true);
    const size = source.userData.assetSize;
    const scalar = options.height ? options.height / size.y : options.width ? options.width / Math.max(size.x, size.z) : options.scale ?? 1;
    const scale = options.scaleVector ?? new THREE.Vector3(scalar, scalar, scalar);
    model.scale.copy(scale);
    model.position.y = -source.userData.assetMinY * scale.y;
    model.rotation.y = options.rotationY ?? 0;
    const wrapper = new THREE.Group();
    wrapper.add(model);
    wrapper.userData.assetName = name;
    wrapper.userData.assetSize = size.clone().multiply(scale);
    wrapper.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry = child.geometry.clone();
      child.material = Array.isArray(child.material) ? child.material.map((material) => material.clone()) : child.material.clone();
      child.castShadow = options.castShadow ?? true;
      child.receiveShadow = options.receiveShadow ?? true;
    });
    return wrapper;
  }

  hasModel(name) {
    return this.models.has(name);
  }

  getTexture(name) {
    return this.textures.get(name) ?? null;
  }
}
