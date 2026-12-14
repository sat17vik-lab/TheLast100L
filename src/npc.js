// Humanoid NPC builder + animation. Shared geometries/materials keep it cheap.
import * as THREE from 'three';

const G = {
  limb: new THREE.CapsuleGeometry(0.075, 0.38, 4, 8),
  arm: new THREE.CapsuleGeometry(0.06, 0.34, 4, 8),
  torso: new THREE.CapsuleGeometry(0.19, 0.38, 4, 12),
  head: new THREE.SphereGeometry(0.115, 20, 16),
  hair: new THREE.SphereGeometry(0.124, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  eye: new THREE.SphereGeometry(0.014, 6, 6),
  brow: new THREE.BoxGeometry(0.04, 0.008, 0.01),
  mouth: new THREE.BoxGeometry(0.045, 0.008, 0.01),
  hand: new THREE.SphereGeometry(0.045, 8, 6),
  shoe: new THREE.BoxGeometry(0.1, 0.06, 0.22),
  coat: new THREE.CylinderGeometry(0.2, 0.27, 0.75, 12, 1, true),
  skirt: new THREE.CylinderGeometry(0.17, 0.3, 0.8, 12, 1, true),
  hat: new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
  brim: new THREE.CylinderGeometry(0.17, 0.17, 0.015, 14),
  turban: new THREE.SphereGeometry(0.135, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
  glasses: new THREE.TorusGeometry(0.025, 0.005, 4, 12),
  beard: new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.5),
  bucket: new THREE.CylinderGeometry(0.13, 0.1, 0.24, 10),
  stripe: new THREE.CylinderGeometry(0.195, 0.195, 0.05, 12, 1, true),
  sign: new THREE.BoxGeometry(0.6, 0.4, 0.02),
  pole: new THREE.CylinderGeometry(0.015, 0.015, 1.2, 5),
  steth: new THREE.TorusGeometry(0.1, 0.008, 4, 12, Math.PI),
  bottle: new THREE.CylinderGeometry(0.03, 0.03, 0.18, 8),
};
const M = {};
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!M[k]) M[k] = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.8, metalness: o.m ?? 0, emissive: o.e || '#000', emissiveIntensity: o.ei ?? 1, side: o.ds ? THREE.DoubleSide : THREE.FrontSide });
  return M[k];
}

const OUTFITS = {
  doctor: { shirt: '#9fb7c9', pants: '#2e3440', coat: '#f2f2ee', shoes: '#222' },
  nurse: { shirt: '#3fa7a0', pants: '#3fa7a0', shoes: '#eee' },
  admin: { shirt: '#5d4b7a', pants: '#2b2b33', shoes: '#222', skirt: '#2b2b33' },
  saree: { shirt: '#b8323f', pants: '#b8323f', skirt: '#d24a3a', sash: '#e8b24a', shoes: '#5a3a22' },
  elder: { shirt: '#e8e2d2', pants: '#e8e2d2', shoes: '#4a3a2a' },
  child: { shirt: '#3a7bd5', pants: '#3a3a44', shoes: '#c33' },
  manager: { shirt: '#dfe6ee', pants: '#3a3f4a', coat: '#4a5568', shoes: '#111' },
  worker: { shirt: '#3f5466', pants: '#2c3a47', vest: '#ff7a1a', hardhat: '#ffd21a', shoes: '#3a2a1a' },
  fire: { shirt: '#3a2a20', pants: '#3a2a20', coat: '#b33a1e', stripe: '#e6e04a', shoes: '#111' },
  police: { shirt: '#b8a57a', pants: '#3a4a6a', shoes: '#111', cap: '#2a3550' },
  suit: { shirt: '#ffffff', pants: '#2a2c33', coat: '#3a3d47', shoes: '#111' },
  casual: { shirt: '#6a8a5a', pants: '#3a3a4a', shoes: '#444' },
  casual2: { shirt: '#c9a24a', pants: '#4a3a2a', shoes: '#333' },
  casual3: { shirt: '#7a4a8a', pants: '#2a2a3a', shoes: '#333' },
  kurta: { shirt: '#e6dcc4', pants: '#e6dcc4', shoes: '#5a4030', coat: '#d8ccb0' },
  patient: { shirt: '#a9c7d8', pants: '#a9c7d8', shoes: '#ddd' },
};

const SKINS = ['#8a5a3b', '#a3714e', '#b5835e', '#9c6a48', '#c08a63', '#7a4e33'];
const HAIRS = ['#0f0b08', '#1b1410', '#2a2420', '#d8d8d8', '#3a2a1a'];

export function buildHuman(def = {}, rand = Math.random) {
  const o = OUTFITS[def.outfit] || OUTFITS.casual;
  const skin = def.skin || SKINS[Math.floor(rand() * SKINS.length)];
  const hair = def.hair || HAIRS[Math.floor(rand() * 3)];
  const female = def.female ?? (def.outfit === 'saree' || rand() < 0.4 && !['worker', 'fire', 'manager', 'suit'].includes(def.outfit));
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const sm = mat(skin, { r: 0.6 });
  const add = (geo, m, x, y, z, parent = body) => { const ms = new THREE.Mesh(geo, m); ms.position.set(x, y, z); parent.add(ms); return ms; };

  // legs with hip pivots
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.09 * s, 0.86, 0); body.add(hip);
    add(G.limb, mat(o.pants), 0, -0.28, 0, hip).scale.set(1.1, 1.05, 1.1);
    const shoe = add(G.shoe, mat(o.shoes, { r: 0.5 }), 0, -0.82 + 0.03, 0.04, hip);
    legs.push(hip);
  }
  // torso
  const torso = add(G.torso, mat(o.shirt), 0, 1.22, 0);
  torso.scale.set(female ? 0.92 : 1, 1, 0.68);
  if (o.coat) { const c = add(G.coat, mat(o.coat, { ds: true }), 0, 1.06, 0); c.scale.set(1.02, 1, 0.75); }
  if (o.skirt && female) { const sk = add(G.skirt, mat(o.skirt, { ds: true }), 0, 0.5, 0); sk.scale.set(1, 1, 0.8); legs.forEach(l => l.visible = def.outfit !== 'saree'); }
  if (o.sash) { const sa = add(G.stripe, mat(o.sash, { ds: true }), 0.02, 1.25, 0); sa.rotation.z = 0.7; sa.scale.set(1.05, 4, 0.75); }
  if (o.vest) { const v = add(G.stripe, mat(o.vest, { ds: true, e: '#ff5a00', ei: 0.15 }), 0, 1.25, 0); v.scale.set(1.04, 7, 0.72); }
  if (o.stripe) { for (const y of [1.05, 1.32]) { const st = add(G.stripe, mat(o.stripe, { e: o.stripe, ei: 0.35 }), 0, y, 0); st.scale.set(1.07, 1, 0.78); } }
  if (def.outfit === 'doctor') { const s = add(G.steth, mat('#222', { m: 0.6, r: 0.3 }), 0, 1.38, 0.13); s.rotation.x = 0.3; s.rotation.z = Math.PI; }
  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set((female ? 0.2 : 0.235) * s, 1.48, 0); body.add(sh);
    add(G.arm, mat(o.coat || (def.outfit === 'elder' || def.outfit === 'kurta' ? o.shirt : o.shirt)), 0, -0.24, 0, sh);
    add(G.hand, sm, 0, -0.5, 0, sh);
    sh.rotation.z = 0.08 * s;
    arms.push(sh);
  }
  // head
  const neck = new THREE.Group(); neck.position.set(0, 1.6, 0); body.add(neck);
  add(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 8), sm, 0, 0.0, 0, neck);
  const head = add(G.head, sm, 0, 0.13, 0.0, neck); head.scale.set(0.92, 1.08, 1);
  const hm = mat(hair, { r: 0.9 });
  if (def.turban) { const t = add(G.turban, mat('#1d2f6b'), 0, 0.17, -0.005, neck); t.scale.set(1.02, 1.15, 1.05); }
  else if (o.hardhat) { add(G.hat, mat(o.hardhat, { r: 0.4 }), 0, 0.18, 0, neck); add(G.brim, mat(o.hardhat, { r: 0.4 }), 0, 0.185, 0.02, neck); }
  else if (o.cap) { add(G.hat, mat(o.cap), 0, 0.19, 0, neck).scale.set(1, 0.6, 1); const b = add(G.brim, mat('#111'), 0, 0.2, 0.07, neck); b.scale.set(0.6, 1, 0.6); }
  else {
    const hh = add(G.hair, hm, 0, 0.14, -0.012, neck); hh.scale.set(0.98, 1.12, 1.06); hh.rotation.x = -0.5;
    if (female) { const bun = add(G.hand, hm, 0, 0.16, -0.12, neck); bun.scale.setScalar(1.4); const back = add(G.head, hm, 0, 0.08, -0.04, neck); back.scale.set(0.95, 0.9, 0.85); }
  }
  // face
  const eyeM = mat('#120c08', { r: 0.2 });
  for (const s of [-1, 1]) { add(G.eye, eyeM, 0.038 * s, 0.15, 0.1, neck); const b = add(G.brow, hm, 0.038 * s, 0.177, 0.105, neck); b.rotation.z = -0.12 * s; }
  const mouth = add(G.mouth, mat('#5a2a22'), 0, 0.075, 0.105, neck);
  if (def.beard) { add(G.beard, hm, 0, 0.11, 0.025, neck).scale.set(0.95, 1, 1); }
  if (def.glasses) { for (const s of [-1, 1]) add(G.glasses, mat('#111', { m: 0.8, r: 0.3 }), 0.04 * s, 0.15, 0.112, neck); }
  // props
  let prop = null;
  if (def.carry === 'bucket') { prop = add(G.bucket, mat(['#2f6fd0', '#d0402f', '#e0c030', '#3aa060'][Math.floor(rand() * 4)], { r: 0.5 }), 0, -0.58, 0.02, arms[1]); }
  if (def.carry === 'bottle') { prop = add(G.bottle, mat('#bfe6ff', { r: 0.1, m: 0.1 }), 0, -0.55, 0.05, arms[0]); }
  if (def.carry === 'sign') { const p = add(G.pole, mat('#6a4a2a'), 0, -0.3, 0.05, arms[1]); const sg = add(G.sign, mat('#f4efe2'), 0, 0.35, 0, p); arms[1].rotation.x = -2.6; prop = p; }

  let scale = def.child ? 0.62 : (def.elder || def.outfit === 'elder') ? 0.95 : female ? 0.95 : 1 + (rand() - 0.5) * 0.08;
  root.scale.setScalar(scale);
  body.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
  return { root, body, legs, arms, neck, mouth, torso, phase: rand() * 10, stoop: (def.outfit === 'elder') ? 0.25 : 0 };
}

// Per-frame animation
export function animateHuman(h, t, dt, state) {
  const { walking = false, talking = false, stress = 0, lookYaw = 0, sitting = false, cheer = false } = state;
  const p = t * (walking ? 7 : 1.6) + h.phase;
  if (walking) {
    const s = Math.sin(p);
    h.legs[0].rotation.x = s * 0.55; h.legs[1].rotation.x = -s * 0.55;
    if (!h.signArm) { h.arms[0].rotation.x = -s * 0.45; h.arms[1].rotation.x = s * 0.45; }
    h.body.position.y = Math.abs(Math.cos(p)) * 0.04;
  } else if (sitting) {
    h.legs[0].rotation.x = h.legs[1].rotation.x = -1.4; h.body.position.y = -0.42;
  } else {
    h.legs[0].rotation.x *= 0.85; h.legs[1].rotation.x *= 0.85;
    h.body.position.y = Math.sin(p) * 0.006;
    const br = 1 + Math.sin(p * 1.3) * 0.015; h.torso.scale.y = br;
    if (cheer) { h.arms[0].rotation.x = -2.6 + Math.sin(t * 8) * 0.3; h.arms[1].rotation.x = -2.6 + Math.cos(t * 8) * 0.3; }
    else if (talking) { h.arms[1].rotation.x = -0.6 + Math.sin(t * 3.1) * 0.35; h.arms[0].rotation.x = -0.2 + Math.sin(t * 2.3) * 0.15; }
    else if (!h.carryHold) { h.arms[0].rotation.x *= 0.9; h.arms[1].rotation.x *= 0.9; }
  }
  // posture reflects stress (low sector stability) and age
  const stoop = h.stoop + stress * 0.25;
  h.body.rotation.x = stoop * 0.35;
  h.neck.rotation.x = stoop * 0.6 - (talking ? 0.1 : 0);
  h.neck.rotation.y += (lookYaw - h.neck.rotation.y) * Math.min(1, dt * 4);
  h.mouth.scale.y = talking ? 1 + Math.abs(Math.sin(t * 14)) * 3 : 1;
}

export const CROWD_SKINS = SKINS;
