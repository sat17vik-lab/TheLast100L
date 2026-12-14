// ============================================================================
// Conspiracy locations: secret pipeline M-7, Reed Bottling Works, Government
// Records Archive (surface) + Maintenance Tunnel M-7 and Site R-7 (underground).
// ============================================================================
import * as THREE from 'three';
import * as TX from './textures.js';

export const FACILITY_ORIGIN = new THREE.Vector3(2000, 0, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function flowTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, '#0b3550'); g.addColorStop(0.5, '#4fc3f7'); g.addColorStop(1, '#0b3550'); x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.5})`; x.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 6, 10 + Math.random() * 30); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function rippleTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#0c2a36'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(140,210,240,${0.05 + Math.random() * 0.15})`; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); const cx = Math.random() * S, cy = Math.random() * S, r = 8 + Math.random() * 40; x.ellipse(cx, cy, r, r * 0.35, 0, 0, 7); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------- surface
export function buildConspiracySurface(w) {
  const M = w.M, B = w.batch;
  const blue = new THREE.MeshStandardMaterial({ color: '#2f6fa8', roughness: 0.35, metalness: 0.6 });
  const darkM = new THREE.MeshStandardMaterial({ color: '#23282d', roughness: 0.5, metalness: 0.6 });
  const yellow = new THREE.MeshStandardMaterial({ color: '#e8b923', roughness: 0.6 });
  const redLed = new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff2020', emissiveIntensity: 2 });
  w.cx = { flowMats: [], ledMats: [redLed] };

  // ---- Discovery 1: secret pipeline M-7 (industrial district, east edge)
  const pz = -20;
  B.add(new THREE.CylinderGeometry(0.42, 0.42, 22, 16), blue, [113, 1.0, pz], [0, 0, Math.PI / 2]);
  B.add(new THREE.CylinderGeometry(0.42, 0.42, 1.6, 16), blue, [102, 0.5, pz], null); // riser from the ground
  B.add(new THREE.TorusGeometry(0.42, 0.42, 10, 16, Math.PI / 2), blue, [102.42, 1.0, pz], [Math.PI / 2, 0, 0]);
  for (let x = 104; x <= 124; x += 4) { B.add(new THREE.BoxGeometry(0.2, 1, 0.9), darkM, [x, 0.5, pz]); B.add(new THREE.CylinderGeometry(0.56, 0.56, 0.14, 16), darkM, [x + 1, 1.0, pz], [0, 0, Math.PI / 2]); }
  // inspection window: glass sleeve with visible moving water
  const ft = flowTexture(); ft.repeat.set(1, 3); w.cx.flowMats.push(ft);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.6, 16, 1, true), new THREE.MeshStandardMaterial({ map: ft, emissiveMap: ft, emissive: '#9fe0ff', emissiveIntensity: 0.6, roughness: 0.1 }));
  water.rotation.z = Math.PI / 2; water.position.set(110.6, 1.0, pz); w.root.add(water);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.7, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.2 }));
  glass.rotation.z = Math.PI / 2; glass.position.copy(water.position); w.root.add(glass);
  B.add(new THREE.BoxGeometry(1.9, 0.08, 1.0), darkM, [110.6, 0.55, pz]); // cut-out bed
  w.collider(113, pz, 24, 1.2);
  // the enclave gate where the pipe disappears
  B.add(new THREE.BoxGeometry(0.6, 4.5, 12), M.white, [126.4, 2.25, pz]);
  w.sign('RIVERVIEW ENCLAVE\nPRIVATE · NO ENTRY', 5, 1.6, [126.05, 3.2, pz - 3.2], -Math.PI / 2, { bg: '#1c3a2a', fg: '#d8f0d8', font: 'bold 64px Georgia', pw: 640, ph: 205, glow: 0.3 });
  // meter box (Suspicious Water Meter)
  B.add(new THREE.BoxGeometry(1.2, 1.4, 0.7), M.metal, [114.5, 0.7, pz + 1.6]);
  w.sign('M-7 BULK METER\nSTATUS: DECOMMISSIONED 2041', 1.1, 0.42, [114.5, 1.12, pz + 1.96], 0, { bg: '#e8e2d0', fg: '#222', font: 'bold 34px Arial', pw: 512, ph: 196 });
  const dial = w.sign('0041287', 0.6, 0.16, [114.5, 0.75, pz + 1.96], 0, { bg: '#101010', fg: '#7fff7f', font: 'bold 60px monospace', pw: 256, ph: 68, glow: 0.8 });
  w.cx.meterDial = dial;
  w.collider(114.5, pz + 1.6, 1.4, 0.9);
  // security camera on a pole
  B.add(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8), M.metal, [118, 2.1, pz + 2.6]);
  B.add(new THREE.BoxGeometry(0.4, 0.3, 0.8), M.white, [118, 4.2, pz + 2.2], [0.35, 0.6, 0]);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), redLed); led.position.set(117.8, 4.15, pz + 1.85); w.root.add(led);
  // maintenance hatch (restricted access door)
  B.add(new THREE.BoxGeometry(2.4, 1.0, 2.4), M.darkConcrete, [106, 0.5, pz + 4]);
  B.add(new THREE.BoxGeometry(1.8, 0.12, 1.8), M.rust, [106, 1.06, pz + 4]);
  B.add(new THREE.BoxGeometry(1.6, 0.04, 0.1), yellow, [106, 1.13, pz + 3.3]); B.add(new THREE.BoxGeometry(1.6, 0.04, 0.1), yellow, [106, 1.13, pz + 4.7]);
  w.sign('MAINTENANCE TUNNEL M-7\nAUTHORISED PERSONNEL ONLY', 2.2, 0.6, [106, 1.75, pz + 5.25], 0, { bg: '#e8b923', fg: '#111', font: 'bold 44px Arial', pw: 640, ph: 175 });
  B.add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), M.metal, [105, 0.8, pz + 5.2]); B.add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), M.metal, [107, 0.8, pz + 5.2]);
  w.collider(106, pz + 4, 2.4, 2.4);
  // maintenance documents on a crate
  B.add(new THREE.BoxGeometry(1, 0.8, 0.8), M.wood, [102.5, 0.4, pz + 3]);
  B.add(new THREE.BoxGeometry(0.3, 0.02, 0.4), M.white, [102.5, 0.82, pz + 3]);
  w.collider(102.5, pz + 3, 1, 0.8);
  w.points.cxPipe = V(110.6, 1, pz); w.points.cxHatch = V(106, 0, pz + 6.2);
  w.interact({ id: 'cx_pipe', pos: V(110.6, 1.2, pz + 1.2), r: 3, label: 'Inspect the unmarked pipeline', key: 'cx', act: 'pipe', enabled: () => w.cxOn && w.cxOn('pipeline') });
  w.interact({ id: 'cx_meter', pos: V(114.5, 1.2, pz + 2.4), r: 2.6, label: 'Read the "decommissioned" water meter', key: 'cx', act: 'meter', enabled: () => w.cxOn && w.cxOn('pipeline') });
  w.interact({ id: 'cx_maint', pos: V(102.5, 1.0, pz + 3.8), r: 2.4, label: 'Read the maintenance clipboard', key: 'cx', act: 'maint', enabled: () => w.cxOn && w.cxOn('pipeline') });
  w.interact({ id: 'cx_hatch', pos: V(106, 1.2, pz + 5.6), r: 2.6, label: 'Maintenance Tunnel M-7 hatch', key: 'cx', act: 'hatch', enabled: () => w.cxOn && w.cxOn('pipeline') });

  // ---- Discovery 3: Reed Bottling Works (running during the emergency)
  w.building(40, -112, 24, 12, 9, M.indus);
  w.sign('REED BOTTLING WORKS', 12, 1.3, [40, 7.6, -105.85], 0, { bg: '#0e3a5a', fg: '#9fe0ff', font: 'bold 80px Arial', pw: 1024, ph: 110, glow: 0.8 });
  const lit = new THREE.MeshStandardMaterial({ color: '#ffe8b0', emissive: '#ffd27a', emissiveIntensity: 1.3 });
  for (let i = 0; i < 6; i++) B.add(new THREE.BoxGeometry(2.2, 1.2, 0.08), lit, [30 + i * 4, 4, -105.9]);
  B.add(new THREE.BoxGeometry(3, 3.2, 0.1), M.metal, [46, 1.6, -105.9]);
  const tankM = new THREE.MeshStandardMaterial({ color: '#d8dde0', roughness: 0.35, metalness: 0.6 });
  for (const z of [-108, -114, -120]) { w.tank(58, z, 2.6, 8, tankM); w.sign('92%', 1, 0.5, [58, 3.2, z + 2.62], 0, { bg: '#062', fg: '#9f9', font: 'bold 60px monospace', pw: 128, ph: 64, glow: 1 }); }
  B.add(new THREE.CylinderGeometry(0.3, 0.3, 16, 12), blue, [58, 8.3, -114], [Math.PI / 2, 0, 0]);
  w.truck(36, -101, Math.PI / 2, '#2f6fa8', '#e8eef2', 'REED', { labelColor: '#0e3a5a' });
  w.interact({ id: 'cx_tanks', pos: V(55, 1.5, -111), r: 3.5, label: 'Inspect the factory storage tanks', key: 'cx', act: 'tanks', enabled: () => w.cxOn && w.cxOn('factory') });
  w.interact({ id: 'cx_office', pos: V(46, 1.5, -105.2), r: 3, label: 'Search the factory office', key: 'cx', act: 'office', enabled: () => w.cxOn && w.cxOn('factory') });

  // ---- Discovery 2: Government Records Archive + security checkpoint (public facilities)
  w.building(104, 98, 12, 12, 7, M.office);
  w.sign('GOVERNMENT RECORDS ARCHIVE\nRESTRICTED', 7, 1.4, [104, 5.4, 91.75], 0, { bg: '#2a1a1a', fg: '#ff9a8a', font: 'bold 54px Arial', pw: 768, ph: 154, glow: 0.4 });
  B.add(new THREE.BoxGeometry(2.4, 3, 0.1), M.metal, [104, 1.5, 91.85]);
  B.add(new THREE.BoxGeometry(2, 2.6, 2), M.white, [96.5, 1.3, 88]);
  B.add(new THREE.BoxGeometry(2.1, 0.2, 2.1), darkM, [96.5, 2.7, 88]);
  B.add(new THREE.BoxGeometry(5, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: '#d32f2f' }), [100, 1.1, 87.2]);
  w.sign('SECURITY CHECKPOINT', 2, 0.3, [96.5, 2.2, 89.02], 0, { bg: '#111', fg: '#ffcc00', font: 'bold 48px Arial', pw: 512, ph: 77 });
  w.collider(96.5, 88, 2.2, 2.2);
  B.add(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8), M.metal, [110.5, 1.8, 91]);
  B.add(new THREE.BoxGeometry(0.35, 0.28, 0.7), M.white, [110.3, 3.6, 90.7], [0.3, -0.7, 0]);
  w.interact({ id: 'cx_archive', pos: V(104, 1.5, 90.6), r: 3, label: 'Government Records Archive (restricted)', key: 'cx', act: 'archive', enabled: () => w.cxOn && w.cxOn('archive') });

  w.anim.push((t, dt) => { for (const f of w.cx.flowMats) f.offset.y -= dt * 1.8; redLed.emissiveIntensity = Math.sin(t * 4) > 0 ? 2.2 : 0.2; });
}

// ------------------------------------------------- underground: M-7 & R-7
export function buildFacility(w) {
  const O = FACILITY_ORIGIN; const g = new THREE.Group(); g.position.copy(O); w.scene.add(g); w.facility = g;
  const B = new THREE.Group(); g.add(B);
  const conc = new THREE.MeshStandardMaterial({ map: TX.concrete(21, '#5a5650'), roughness: 0.9 });
  const wet = new THREE.MeshStandardMaterial({ map: TX.concrete(22, '#3e3c39'), roughness: 0.28, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: '#7d858c', roughness: 0.4, metalness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: '#25292d', roughness: 0.5, metalness: 0.6 });
  const blue = new THREE.MeshStandardMaterial({ color: '#2f6fa8', roughness: 0.35, metalness: 0.6 });
  const amber = new THREE.MeshStandardMaterial({ color: '#331a00', emissive: '#ffa020', emissiveIntensity: 2 });
  const red = new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff2a10', emissiveIntensity: 2 });
  const box = (wd, h, d, m, x, y, z, ry = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(wd, h, d), m); b.position.set(x, y, z); b.rotation.y = ry; b.receiveShadow = true; B.add(b); return b; };
  const cyl = (r, h, m, x, y, z, rx = 0, rz = 0, seg = 16) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); c.position.set(x, y, z); c.rotation.set(rx, 0, rz); B.add(c); return c; };
  const col = (minX, maxX, minZ, maxZ) => w.colliders.push({ minX: O.x + minX, maxX: O.x + maxX, minZ: O.z + minZ, maxZ: O.z + maxZ });
  const P = (x, y, z) => V(O.x + x, y, O.z + z);
  w.facLights = [];
  const light = (c, i, d, x, y, z) => { const l = new THREE.PointLight(c, 0, d, 1.6); l.position.set(x, y, z); l.userData.base = i; g.add(l); w.facLights.push(l); return l; };

  // ---- Maintenance Tunnel M-7 (z from +22 to -22)
  const TW = 5, TH = 3.4;
  box(TW, 0.1, 44, wet, 0, -0.05, 0); box(TW, 0.2, 44, conc, 0, TH, 0);
  box(0.3, TH, 44, conc, -TW / 2, TH / 2, 0); box(0.3, TH, 44, conc, TW / 2, TH / 2, 0); box(TW, TH, 0.3, conc, 0, TH / 2, 22);
  for (let z = -18; z <= 18; z += 6) { const a = box(0.25, 0.25, 0.25, amber, -TW / 2 + 0.2, 2.6, z); void a; }
  cyl(0.3, 44, blue, 1.75, 1.0, 0, Math.PI / 2); // the secret main
  for (let z = -20; z <= 20; z += 4) { cyl(0.42, 0.12, dark, 1.75, 1.0, z, Math.PI / 2); box(0.5, 0.95, 0.15, dark, 1.75, 0.45, z); }
  box(0.4, 0.1, 44, steel, -1.9, 3.1, 0); // cable tray
  // the glass inspection window in the tunnel (Cinematic 1)
  const ft = flowTexture(); ft.repeat.set(1, 4); w.cx.flowMats.push(ft);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 2.2, 16, 1, true), new THREE.MeshStandardMaterial({ map: ft, emissiveMap: ft, emissive: '#9fe0ff', emissiveIntensity: 0.9, roughness: 0.1 }));
  water.rotation.x = Math.PI / 2; water.position.set(1.75, 1.0, 2); g.add(water);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 2.3, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.22, roughness: 0.05 }));
  sleeve.rotation.x = Math.PI / 2; sleeve.position.copy(water.position); g.add(sleeve);
  const valve = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 20), new THREE.MeshStandardMaterial({ color: '#c62828' })); valve.position.set(1.3, 1.6, -4); valve.rotation.y = Math.PI / 2; g.add(valve);
  // inspection terminal on the west wall
  w.tunnelTerm = w.canvasScreen(512, 300, 1.3, 0.76, [-2.28, 1.55, 2], Math.PI / 2, g);
  box(0.4, 1.1, 1.4, dark, -2.1, 0.55, 2);
  // security camera
  box(0.3, 0.25, 0.6, steel, -1.8, 3.15, 10, 0.5); const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), red); camLed.position.set(-1.65, 3.1, 9.7); g.add(camLed);
  // ladder up
  for (let y = 0.3; y < TH; y += 0.35) box(1, 0.05, 0.05, steel, 0, y, 21.7);
  // blast door at z=-22
  box(TW, TH, 0.4, conc, 0, TH / 2, -22.6);
  const door = box(3.6, 3, 0.35, new THREE.MeshStandardMaterial({ color: '#5a5f63', roughness: 0.4, metalness: 0.7 }), 0, 1.5, -22.2);
  const stripes = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.5), new THREE.MeshStandardMaterial({ map: TX.textTexture('R-7 · RESTRICTED', { w: 512, h: 72, bg: '#e8b923', fg: '#111', font: 'bold 48px Arial' }) }));
  stripes.position.set(0, 2.2, -22.02); door.userData.stripes = stripes; g.add(stripes);
  box(0.4, 0.6, 0.15, dark, -2.0, 1.3, -21.9); const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), red); pad.position.set(-2.0, 1.3, -21.8); g.add(pad);
  w.blastDoor = { door, stripes, pad, open: 0, target: 0, padMat: red };
  w.points.facSpawn = P(0, 0, 19.5); w.points.facTunnelPipe = P(1.75, 1, 2);
  // tunnel colliders
  col(-50, -TW / 2 + 0.4, -22.4, 22); col(TW / 2 - 0.4, 50, -22.4, 22); col(-50, 50, 21.4, 50);
  w.facDoorCollider = { minX: O.x - 3, maxX: O.x + 3, minZ: O.z - 23, maxZ: O.z - 21.6 }; w.colliders.push(w.facDoorCollider);
  light('#ffb060', 9, 14, 0, 2.8, 12); light('#ffb060', 9, 14, 0, 2.8, -4);
  light('#6fd0ff', 4, 4, 1.3, 1.2, 2);
  // extra work lights along the tunnel + a soft fill so the underground scenes read clearly
  for (const z of [18, 5, -9, -18]) light('#ffd09a', 11, 16, 0, 3.0, z);
  { const fill = new THREE.HemisphereLight('#c9d8e6', '#3a3530', 0); fill.userData.base = 0.9; g.add(fill); w.facLights.push(fill); }

  // ---- Site R-7 reservoir hall (z from -22 to -58)
  const HW = 36, HD = 36, HH = 11, hz = -22 - HD / 2;
  box(HW, 0.1, HD, wet, 0, -0.05, hz); box(HW, 0.3, HD, conc, 0, HH, hz);
  box(0.4, HH, HD, conc, -HW / 2, HH / 2, hz); box(0.4, HH, HD, conc, HW / 2, HH / 2, hz); box(HW, HH, 0.4, conc, 0, HH / 2, -22 - HD);
  box((HW - TW) / 2, HH, 0.4, conc, -(HW + TW) / 4, HH / 2, -22.4); box((HW - TW) / 2, HH, 0.4, conc, (HW + TW) / 4, HH / 2, -22.4); box(TW, HH - TH, 0.4, conc, 0, (HH + TH) / 2, -22.4);
  for (let x = -15; x <= 15; x += 6) box(0.5, 0.8, HD, steel, x, HH - 0.5, hz);
  // central pool with the hidden water (reflective)
  const rt = rippleTexture(); rt.repeat.set(3, 3);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ map: rt, color: '#7fb0c0', roughness: 0.06, metalness: 0.65, emissive: '#06222c', emissiveIntensity: 0.6 }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, -0.5, -40); g.add(pool); w.cx.pool = pool; w.cx.ripple = rt;
  for (const [x, z, wd, d] of [[0, -31.8, 16.6, 0.4], [0, -48.2, 16.6, 0.4], [-8.2, -40, 0.4, 16], [8.2, -40, 0.4, 16]]) box(wd, 0.9, d, conc, x, -0.05, z);
  for (const [x, z, wd, d] of [[0, -31.6, 16.6, 0.1], [0, -48.4, 16.6, 0.1], [-8.4, -40, 0.1, 16], [8.4, -40, 0.1, 16]]) box(wd, 0.06, d, new THREE.MeshStandardMaterial({ color: '#e8b923' }), x, 0.42, z);
  col(-8.6, 8.6, -48.6, -31.4);
  // giant storage tanks (west)
  w.cx.tankGauges = [];
  for (const z of [-28, -40, -52]) {
    cyl(3.2, 9, new THREE.MeshStandardMaterial({ color: '#a9b2b8', roughness: 0.35, metalness: 0.7 }), -13.5, 4.5, z, 0, 0, 32);
    cyl(3.3, 0.3, dark, -13.5, 2, z, 0, 0, 32); cyl(3.3, 0.3, dark, -13.5, 7, z, 0, 0, 32);
    const gm = new THREE.MeshStandardMaterial({ color: '#002', emissive: '#40c0ff', emissiveIntensity: 1.5 });
    const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 6, 0.3), gm); gauge.position.set(-10.25, 4.2, z); g.add(gauge); w.cx.tankGauges.push(gauge);
    col(-17, -10, z - 3.4, z + 3.4);
  }
  // pumps & machinery (east)
  w.cx.flywheels = [];
  for (const z of [-30, -38]) {
    box(3, 1.6, 2.2, new THREE.MeshStandardMaterial({ color: '#3d6b5a', roughness: 0.5, metalness: 0.5 }), 13, 0.8, z);
    cyl(0.7, 2.4, steel, 13, 1.9, z, 0, Math.PI / 2);
    const fw = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.12, 8, 24), dark); fw.position.set(11.3, 1.9, z); fw.rotation.y = Math.PI / 2; g.add(fw); w.cx.flywheels.push(fw);
    cyl(0.35, 8, blue, 13, 6, z, 0, 0); col(11, 15, z - 1.4, z + 1.4);
  }
  for (const z of [-28, -40, -52]) cyl(0.32, 22, blue, 0, 9.2, z, 0, Math.PI / 2);
  // control room booth (glass) with console, quality monitor and records cabinet
  box(7, 0.2, 5, dark, 12, 3.2, -49); box(0.15, 3.2, 5, dark, 8.6, 1.6, -49.8);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2.2), new THREE.MeshStandardMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.18, roughness: 0.05 })); gl.position.set(12, 2.0, -46.5); g.add(gl);
  box(3, 1, 1, dark, 12, 0.5, -50.2);
  w.resScreen = w.canvasScreen(512, 300, 2.4, 1.4, [12, 1.85, -50.65], 0, g);
  box(1.2, 2, 0.6, steel, 15.5, 1, -51); // records cabinet
  w.qualScreen = w.canvasScreen(256, 200, 0.9, 0.7, [9.4, 1.6, -51.25], 0, g);
  col(8.5, 15.6, -51.6, -49.6);
  // checkpoint just inside the hall
  box(1.6, 2.4, 1.6, new THREE.MeshStandardMaterial({ color: '#d8d0c0', roughness: 0.7 }), -4.5, 1.2, -25.5);
  box(4, 0.12, 0.12, new THREE.MeshStandardMaterial({ color: '#d32f2f' }), -1.8, 1.1, -25.5);
  col(-5.4, -3.6, -26.4, -24.6);
  // emergency lighting: rotating beacons + amber cages
  w.cx.beacons = [];
  for (const [x, z] of [[-17.4, -26], [17.4, -26], [-17.4, -54], [17.4, -54]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 10), red); b.position.set(x, 8, z); g.add(b); }
  const rot = light('#ff3010', 0, 26, 0, 8.5, -40); rot.userData.base = 0; w.cx.alarm = rot;
  light('#ffb060', 14, 26, -9, 8, -30); light('#ffb060', 14, 26, 9, 8, -50); light('#9fd8ff', 10, 20, 0, 5, -40); light('#ffffff', 8, 10, 12, 2.6, -48.5);
  // hall bounds
  col(-50, -HW / 2 + 0.6, -60, -22); col(HW / 2 - 0.6, 50, -60, -22); col(-50, 50, -100, -22 - HD + 0.6);
  // drips from the ceiling (water dripping effects)
  w.points.facDrips = [P(-6, HH - 0.3, -34), P(5, HH - 0.3, -44), P(-2, TH - 0.1, -10), P(1, TH - 0.1, 14)];
  w.points.facHall = P(0, 0, -27);
  // interactions
  const IA = (id, pos, r, label, act, en) => w.interact({ id, pos, r, label, key: 'cx', act, enabled: () => w.inFacility && (!en || en()) });
  IA('cx_tterm', P(-1.6, 1.4, 2), 2.4, 'Inspection terminal (pipe M-7)', 'tterm');
  IA('cx_tpipe', P(1.1, 1.2, 2), 2.2, 'Look at the water in the pipe', 'tpipe');
  IA('cx_blast', P(-1.6, 1.3, -20.8), 2.6, 'R-7 blast door', 'blast', () => !w.blastDoor.isOpen);
  IA('cx_fexit', P(0, 1.2, 20.5), 2.6, 'Climb the ladder to the surface', 'fexit');
  IA('cx_rescon', P(12, 1.2, -48.6), 2.6, 'Site R-7 control console (purification, pumps, transfers)', 'rescon');
  IA('cx_quality', P(9.4, 1.2, -50), 2.2, 'Water quality monitor', 'quality');
  IA('cx_records', P(15.5, 1.2, -49.8), 2.2, 'Government storage records cabinet', 'records');
  IA('cx_tanksR', P(-9.6, 1.4, -40), 3, 'Inspect the reservoir storage tanks', 'rtanks');

  w.anim.push((t, dt) => {
    const bd = w.blastDoor; bd.open += (bd.target - bd.open) * Math.min(1, dt * 1.2);
    bd.door.position.y = 1.5 + bd.open * 2.9; bd.stripes.position.y = 2.2 + bd.open * 2.9;
    w.facDoorCollider.minX = bd.open > 0.8 ? O.x + 99 : O.x - 3; w.facDoorCollider.maxX = bd.open > 0.8 ? O.x + 99 : O.x + 3;
    if (!w.inFacility) return;
    rt.offset.x += dt * 0.01; rt.offset.y += dt * 0.006; pool.position.y = -0.5 + Math.sin(t * 0.7) * 0.01;
    rot.intensity = w.cx.alarmOn ? (Math.sin(t * 5) > 0 ? 30 : 4) : 0;
    w.cx.flywheels.forEach(f => f.rotation.x += dt * (w.cx.pumpOn ? 9 : 0));
    camLed.material.emissiveIntensity = Math.sin(t * 3) > 0 ? 2 : 0.2;
  });
}
