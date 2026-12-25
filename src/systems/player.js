import * as THREE from 'three';

export class Player {
  constructor(scene, camera, terrain, assets = null) {
    this.scene = scene;
    this.camera = camera;
    this.terrain = terrain;
    this.assets = assets;
    this.yaw = Math.PI;
    this.pitch = 0.38;
    this.position = new THREE.Vector3(0, terrain.heightAt(0, 12), 12);
    this.forward = new THREE.Vector3(0, 0, -1);
    this.velocity = new THREE.Vector3();
    this.cameraLookAt = this.position.clone().add(new THREE.Vector3(0, 1.45, 0));
    this.moving = false;
    this.speed = 0;
    this.slope = 0;
    this.walkTime = 0;
    this.mesh = this.createMesh();
    this.mesh.position.copy(this.position);
    scene.add(this.mesh);
    this.camera.position.set(0, this.position.y + 5, 19);
    this.camera.lookAt(this.cameraLookAt);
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
    const scanner = this.assets?.create('scanner', { scale: 0.55 }) ?? null;
    if (scanner) {
      scanner.position.set(0.48, 1.05, 0.32);
      scanner.rotation.set(-0.35, 0.2, -0.15);
      group.add(scanner);
    }
    const saw = this.assets?.create('saege', { scale: 0.45 }) ?? null;
    if (saw) {
      saw.position.set(0.35, 1.05, 0.28);
      saw.rotation.set(0.1, 0.15, -0.25);
      group.add(saw);
    }
    group.userData.tools = { scanner, saw };
    group.userData.legs = legs;
    return group;
  }

  setTool(tool) {
    this.tool = tool;
    if (!this.mesh.userData.tools) return;
    const { scanner, saw } = this.mesh.userData.tools;
    if (scanner) scanner.visible = tool === 'scanner';
    if (saw) saw.visible = tool === 'saw';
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
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const direction = new THREE.Vector3();
    if (canMove) {
      const vertical = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
      const horizontal = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      direction.addScaledVector(forward, vertical).addScaledVector(right, horizontal);
    }
    const hasInput = direction.lengthSq() > 0;
    if (hasInput) direction.normalize();
    this.slope = this.terrain.slopeAt(this.position.x, this.position.z);
    let maximumSpeed = keys.ShiftLeft || keys.ShiftRight ? 8.2 : 5.8;
    maximumSpeed /= 1 + dragMass * 0.12;
    if (dragMass > 1.4 && this.slope > 0.72) maximumSpeed *= 0.45;
    const targetVelocity = direction.multiplyScalar(maximumSpeed);
    const response = hasInput ? 18 : 22;
    this.velocity.lerp(targetVelocity, 1 - Math.exp(-dt * response));
    if (this.velocity.lengthSq() < 0.0025) this.velocity.set(0, 0, 0);
    this.position.addScaledVector(this.velocity, dt);
    this.position.x = THREE.MathUtils.clamp(this.position.x, -80, 80);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -80, 80);
    this.position.y = this.terrain.heightAt(this.position.x, this.position.z);
    this.speed = this.velocity.length();
    this.moving = this.speed > 0.2;
    if (this.moving) this.walkTime += dt * this.speed * 2.4;
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;
    const swing = this.moving ? Math.sin(this.walkTime) * Math.min(0.55, this.speed * 0.1) : 0;
    this.mesh.userData.legs[0].rotation.x = swing;
    this.mesh.userData.legs[1].rotation.x = -swing;
    this.mesh.userData.arm.rotation.x = -swing * 0.7;
  }

  updateCamera(dt) {
    const forward = this.getForward();
    const distance = 6.4;
    const desired = this.position.clone().addScaledVector(forward, -distance);
    desired.y += 3.2 + this.pitch * 4;
    const ground = this.terrain.heightAt(desired.x, desired.z) + 1;
    desired.y = Math.max(desired.y, ground);
    this.camera.position.lerp(desired, 1 - Math.exp(-dt * 14));
    const lookTarget = this.position.clone().addScaledVector(forward, 2.4);
    lookTarget.y += 1.45;
    this.cameraLookAt.lerp(lookTarget, 1 - Math.exp(-dt * 18));
    this.camera.lookAt(this.cameraLookAt);
    this.mesh.visible = true;
  }

  stop() {
    this.velocity.set(0, 0, 0);
    this.speed = 0;
    this.moving = false;
  }

  setAnalysisCamera(stumpPosition, radius) {
    const distance = Math.max(3.2, radius * 3.4 + 1.8);
    this.camera.position.set(stumpPosition.x, stumpPosition.y + distance, stumpPosition.z + distance * 0.72);
    this.cameraLookAt.copy(stumpPosition);
    this.camera.lookAt(this.cameraLookAt);
    this.stop();
    this.mesh.visible = false;
  }
}
