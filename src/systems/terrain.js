import * as THREE from 'three';

export function riverX(z) {
  return 22 + Math.sin(z * 0.045) * 10;
}

export function baseHeight(x, z) {
  const distanceToCamp = Math.hypot(x, z);
  const clearing = Math.exp(-(distanceToCamp * distanceToCamp) / 420);
  const hills = Math.sin(x * 0.055) * 1.8 + Math.cos(z * 0.048) * 1.5 + Math.sin((x + z) * 0.027) * 2.2;
  const ravineDistance = x - riverX(z);
  const ravine = Math.exp(-(ravineDistance * ravineDistance) / 65) * 5.2;
  return hills * (1 - clearing * 0.94) - ravine * (1 - clearing * 0.96);
}

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.modifications = [];
    this.geometry = new THREE.PlaneGeometry(170, 170, 84, 84);
    this.geometry.rotateX(-Math.PI / 2);
    const colors = new Float32Array(this.geometry.attributes.position.count * 3);
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.updateMesh();
    this.createWater();
  }

  heightAt(x, z) {
    let height = baseHeight(x, z);
    for (const modification of this.modifications) {
      const distance = Math.hypot(x - modification.x, z - modification.z);
      if (distance < modification.radius) {
        const fallout = 1 - distance / modification.radius;
        height += modification.strength * fallout * fallout;
      }
    }
    return height;
  }

  gradientAt(x, z) {
    const epsilon = 0.45;
    return {
      x: (this.heightAt(x + epsilon, z) - this.heightAt(x - epsilon, z)) / (epsilon * 2),
      z: (this.heightAt(x, z + epsilon) - this.heightAt(x, z - epsilon)) / (epsilon * 2)
    };
  }

  slopeAt(x, z) {
    const gradient = this.gradientAt(x, z);
    return Math.hypot(gradient.x, gradient.z);
  }

  addModification(x, z, type) {
    this.modifications.push({ x, z, type, radius: 4.5, strength: type === 'ramp' ? 1.35 : -1.35 });
    if (this.modifications.length > 100) this.modifications.shift();
    this.updateMesh();
  }

  updateMesh() {
    const positions = this.geometry.attributes.position;
    const colors = this.geometry.attributes.color;
    const color = new THREE.Color();
    for (let index = 0; index < positions.count; index += 1) {
      const x = positions.getX(index);
      const z = positions.getZ(index);
      const y = this.heightAt(x, z);
      positions.setY(index, y);
      const riverDistance = Math.abs(x - riverX(z));
      const variation = Math.sin(x * 0.31 + z * 0.17) * 0.025;
      if (riverDistance < 5 && y < -1.2) {
        color.setHSL(0.11, 0.2, 0.31 + variation);
      } else if (y > 4.2) {
        color.setHSL(0.29, 0.22, 0.29 + variation);
      } else {
        color.setHSL(0.31 + variation * 0.3, 0.32, 0.34 + variation + Math.max(0, y) * 0.008);
      }
      colors.setXYZ(index, color.r, color.g, color.b);
    }
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }

  createWater() {
    const vertices = [];
    const indices = [];
    const segments = 90;
    for (let index = 0; index <= segments; index += 1) {
      const z = -85 + index / segments * 170;
      const x = riverX(z);
      vertices.push(x - 3.1, -2.65, z, x + 3.1, -2.65, z);
      if (index < segments) {
        const offset = index * 2;
        indices.push(offset, offset + 2, offset + 1, offset + 2, offset + 3, offset + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshPhongMaterial({ color: 0x4f9b9a, transparent: true, opacity: 0.68, shininess: 90, side: THREE.DoubleSide });
    this.water = new THREE.Mesh(geometry, material);
    this.scene.add(this.water);
  }

  update(time) {
    this.water.material.opacity = 0.62 + Math.sin(time * 0.7) * 0.05;
  }
}
