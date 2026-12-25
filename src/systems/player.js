import * as THREE from 'three';

export class Player {
  constructor(scene, camera, terrain) {
    this.scene = scene;
    this.camera = camera;
    this.terrain = terrain;
    this.yaw = Math.PI;
    this.pitch = 0.38;
    this.position = new THREE.Vector3(0, terrain.heightAt(0, 12), 12);
    this.forward = new THREE.Vector3(0, 0, -1);
    this.moving = false;
    this.speed = 0;
    this.slope = 0;
    this.walkTime = 0;
    this.mesh = this.createMesh();
    this.mesh.position.copy(this.position);
    scene.add(this.mesh);
    this.camera.position.set(0, this.position.y + 5, 19);
    this.camera.lookAt(this.position.x, this.position.y + 1.5, this.position.z);
  }

  createMesh() {
    const group = new THREE.Group();
    const coat = new THREE.MeshStandardMaterial({ color: 0xd49a52, roughness: 0.9, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x263c34, roughness: 1, flatShading: true });
    const skin = new THREE.MeshStandardMaterial({ color: 0xd7ae7d, roughness: 1, flatShading: true });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.15, 7), coat);
    body.position.y = 1.25;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), skin);
    head.position.y = 2.05;
    head.castShadow = true;
    group.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.32, 8), dark);
    hat.position.y = 2.32;
    group.add(hat);
    const legs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.75, 0.24), dark);
      leg.position.set(side * 0.2, 0.4, 0);
      leg.castShadow = true;
      group.add(leg);
      legs.push(leg);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.9, 0.2), coat);
      arm.position.set(side * 0.52, 1.3, 0);
      arm.castShadow = true;
      group.add(arm);
      if (side === 1) group.userData.arm = arm;
    }
    group.userData.legs = legs;
    return group;
  }

  handleMouse(deltaX, deltaY) {
    this.yaw -= deltaX * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch + deltaY * 0.0018, 0.12, 0.85);
  }

  getForward() {
    this.forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
    return this.forward;
  }

  update(dt, keys, dragMass = 0, canMove = true) {
    const forward = this.getForward().clone();
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    const direction = new THREE.Vector3();
    if (canMove) {
      const vertical = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
      const horizontal = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      direction.addScaledVector(forward, vertical).addScaledVector(right, horizontal);
    }
    this.moving = direction.lengthSq() > 0;
    if (this.moving) direction.normalize();
    this.slope = this.terrain.slopeAt(this.position.x, this.position.z);
    let speed = keys.ShiftLeft || keys.ShiftRight ? 7.4 : 5.1;
    speed /= 1 + dragMass * 0.17;
    if (dragMass > 1.4 && this.slope > 0.72) speed *= 0.28;
    this.speed = this.moving ? speed : 0;
    if (this.moving) {
      this.position.addScaledVector(direction, speed * dt);
      this.position.x = THREE.MathUtils.clamp(this.position.x, -80, 80);
      this.position.z = THREE.MathUtils.clamp(this.position.z, -80, 80);
      this.walkTime += dt * speed * 2.2;
    }
    this.position.y = this.terrain.heightAt(this.position.x, this.position.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;
    const swing = this.moving ? Math.sin(this.walkTime) * 0.55 : 0;
    this.mesh.userData.legs[0].rotation.x = swing;
    this.mesh.userData.legs[1].rotation.x = -swing;
    this.mesh.userData.arm.rotation.x = -swing * 0.7;
  }

  updateCamera(dt) {
    const forward = this.getForward();
    const distance = 6.8;
    const desired = this.position.clone().addScaledVector(forward, -distance);
    desired.y += 3.2 + this.pitch * 4;
    const ground = this.terrain.heightAt(desired.x, desired.z) + 1;
    desired.y = Math.max(desired.y, ground);
    const blend = 1 - Math.exp(-dt * 10);
    this.camera.position.lerp(desired, blend);
    const lookAt = this.position.clone().addScaledVector(forward, 2.4);
    lookAt.y += 1.45;
    this.camera.lookAt(lookAt);
    this.mesh.visible = true;
  }

  setAnalysisCamera(stumpPosition, radius) {
    const distance = Math.max(3.2, radius * 3.4 + 1.8);
    this.camera.position.set(stumpPosition.x, stumpPosition.y + distance, stumpPosition.z + distance * 0.72);
    this.camera.lookAt(stumpPosition);
    this.mesh.visible = false;
  }
}
