// First-person controller: walk, run, jump, mouse look (pointer lock with
// drag-to-look fallback), AABB collision, footsteps.
import * as THREE from 'three';

export class Player {
  constructor(camera, dom, colliders, audio) {
    this.cam = camera; this.dom = dom; this.colliders = colliders; this.audio = audio;
    this.pos = new THREE.Vector3(0, 0, 18);
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.keys = {}; this.enabled = false; this.sens = 1;
    this.eye = 1.68; this.radius = 0.4; this.onGround = true; this.stepAcc = 0; this.bob = 0;
    this.locked = false; this.dragging = false;
    addEventListener('keydown', e => { this.keys[e.code] = true; if (e.code === 'Space' && this.enabled) e.preventDefault(); });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; });
    document.addEventListener('mousemove', e => {
      if (!this.enabled) return;
      if (this.locked || this.dragging) this.look(e.movementX, e.movementY);
    });
    dom.addEventListener('mousedown', e => { if (!this.enabled) return; this.dragging = true; this.requestLock(); });
    addEventListener('mouseup', () => { this.dragging = false; });
    // touch look
    let lt = null;
    dom.addEventListener('touchstart', e => { const t = e.touches[0]; lt = [t.clientX, t.clientY]; }, { passive: true });
    dom.addEventListener('touchmove', e => { if (!this.enabled || !lt) return; const t = e.touches[0]; this.look((t.clientX - lt[0]) * 2, (t.clientY - lt[1]) * 2); lt = [t.clientX, t.clientY]; }, { passive: true });
  }
  requestLock() {
    if (this.locked || this.lockFailed) return;
    try { const p = this.dom.requestPointerLock(); if (p && p.catch) p.catch(() => { this.lockFailed = true; }); } catch (e) { this.lockFailed = true; }
  }
  releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }
  look(dx, dy) {
    const s = 0.0022 * this.sens;
    this.yaw -= dx * s; this.pitch = THREE.MathUtils.clamp(this.pitch - dy * s, -1.45, 1.45);
  }
  teleport(p, yaw = this.yaw) { this.pos.copy(p); this.pos.y = 0; this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; }

  collide() {
    const r = this.radius;
    for (const c of this.colliders) {
      if (this.pos.x + r <= c.minX || this.pos.x - r >= c.maxX || this.pos.z + r <= c.minZ || this.pos.z - r >= c.maxZ) continue;
      const pushL = this.pos.x + r - c.minX, pushR = c.maxX - (this.pos.x - r), pushU = this.pos.z + r - c.minZ, pushD = c.maxZ - (this.pos.z - r);
      const m = Math.min(pushL, pushR, pushU, pushD);
      if (m === pushL) this.pos.x -= pushL; else if (m === pushR) this.pos.x += pushR; else if (m === pushU) this.pos.z -= pushU; else this.pos.z += pushD;
    }
  }

  update(dt) {
    const k = this.keys;
    if (this.enabled) {
      // keyboard turning for trackpad users
      if (k.ArrowLeft) this.yaw += dt * 2.2; if (k.ArrowRight) this.yaw -= dt * 2.2;
      if (k.ArrowUp && !k.KeyW) this.pitch = Math.min(1.4, this.pitch + dt * 1.2); if (k.ArrowDown && !k.KeyS) this.pitch = Math.max(-1.4, this.pitch - dt * 1.2);
      const f = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), s = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
      const run = k.ShiftLeft || k.ShiftRight;
      const speed = run ? 8.5 : 4.6;
      const fw = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), rt = new THREE.Vector3(-fw.z, 0, fw.x);
      const want = fw.multiplyScalar(f).add(rt.multiplyScalar(s));
      if (want.lengthSq() > 0) want.normalize().multiplyScalar(speed);
      const accel = this.onGround ? 12 : 3;
      this.vel.x += (want.x - this.vel.x) * Math.min(1, accel * dt);
      this.vel.z += (want.z - this.vel.z) * Math.min(1, accel * dt);
      if (k.Space && this.onGround) { this.vel.y = 5.2; this.onGround = false; }
    } else { this.vel.x *= 0.8; this.vel.z *= 0.8; }
    this.vel.y -= 16 * dt;
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y <= 0) { if (!this.onGround && this.vel.y < -4) this.audio?.step(true); this.pos.y = 0; this.vel.y = 0; this.onGround = true; }
    this.collide();
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 0.5) {
      this.bob += dt * hs * 1.6; this.stepAcc += hs * dt;
      if (this.stepAcc > (hs > 6 ? 2.2 : 1.7)) { this.stepAcc = 0; this.audio?.step(); }
    }
    const bobY = Math.sin(this.bob * 2) * 0.035 * Math.min(1, hs / 4);
    this.cam.position.set(this.pos.x, this.pos.y + this.eye + bobY, this.pos.z);
    this.cam.rotation.set(this.pitch, this.yaw, Math.sin(this.bob) * 0.004 * Math.min(1, hs / 4), 'YXZ');
    this.speed = hs;
  }
  forward() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
}
