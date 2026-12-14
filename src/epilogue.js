// ============================================================================
// THE FIRST RAIN — the finale after hour 72.
// 1) A playable minute: the storm breaks, open district valves to catch the rain
//    in the empty reservoirs before it floods away (AQUA points to the heaviest cells).
// 2) Montage: the city builds rainwater harvesting, recharge pits, storage, fixes leaks.
// 3) 2052: the same city, green and full of water.  4) Closing message.
// ============================================================================
import * as THREE from 'three';
import { SECTORS, SECTOR_KEYS } from './config.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const RAIN = { seconds: 60, cap: 20, rate: 0.6, maxOpen: 2, goal: 40 };
export const SAVE_MESSAGE = 'The last 100 litres must never come. Save water today.';

export function installEpilogue(Game) {
  const P = Game.prototype;

  // per-frame weather override (called from loop after world.setTime)
  P.epiFrame = function (dt) {
    const e = this.epi; if (!e) return; const W = this.world;
    e.t += dt;
    if (e.mode === 'rain') {
      W.skyU.top.value.set('#2a3440'); W.skyU.horizon.value.set('#59636e'); W.skyU.night.value = 0.2;
      W.scene.fog.color.set('#4a545e'); W.scene.fog.density = e.game ? 0.0042 : 0.0085;
      W.sun.intensity = 0.25; W.hemi.intensity = 0.55 + e.flash * 2.2; W.hemi.color.set('#b8c8dc');
      e.flash = Math.max(0, e.flash - dt * 2.5);
    } else if (e.mode === 'clear') {
      W.skyU.top.value.set('#3f86d8'); W.skyU.horizon.value.set('#cfe9ff'); W.skyU.night.value = 0; W.skyU.sunDir.value.set(0.4, 0.8, 0.45).normalize(); W.skyU.sunCol.value.set('#fff4d8');
      W.scene.fog.color.set('#cfe4f2'); W.scene.fog.density = 0.0032;
      W.sun.intensity = 2.9; W.sun.color.set('#fff2dc'); W.hemi.intensity = 1.05; W.hemi.color.set('#e8f4ff'); W.hemi.groundColor.set('#5a6a40');
    }
    // rain streaks follow the camera
    if (e.rain) {
      const a = e.rain.geometry.attributes.position, c = this.camera.position, N = a.count / 2;
      e.rain.visible = e.mode === 'rain';
      for (let i = 0; i < N; i++) {
        let x = a.getX(i * 2), y = a.getY(i * 2), z = a.getZ(i * 2);
        y -= dt * 38;
        if (y < 0 || Math.abs(x - c.x) > 70 || Math.abs(z - c.z) > 70) { x = c.x + (Math.random() - 0.5) * 140; z = c.z + (Math.random() - 0.5) * 140; y = c.y + 10 + Math.random() * 50; }
        a.setXYZ(i * 2, x, y, z); a.setXYZ(i * 2 + 1, x + 0.05, y + 1.1, z + 0.02);
      }
      a.needsUpdate = true;
    }
    if (e.cells) e.cells.forEach((c, i) => { const it = e.int ? e.int[i] : 0, on = e.open ? e.open[i] : false; c.visible = e.mode === 'rain'; c.userData.cur.material.opacity = 0.03 + it * 0.16; c.userData.ring.material.opacity = 0.15 + it * 0.55; c.userData.ring.material.color.set(on ? '#5fe08a' : '#45c6ff'); c.userData.ring.scale.setScalar(1 + Math.sin(e.t * 3 + i) * 0.03 * it); });
    if (e.y2052 && W.dust) W.dust.visible = false;
    if (e.calm) { this.protesters.forEach(n => n.h.root.visible = false); if (e.y2052) this.queue.forEach(n => n.h.root.visible = false); }
    if (e.water) e.water.forEach(w => { w.position.y = w.userData.y + Math.sin(e.t * 1.3 + w.userData.ph) * 0.02; });
  };

  P.epiSetup = function () {
    const g = new THREE.Group(); this.scene.add(g);
    const N = 5000, pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 140, y = Math.random() * 80, z = (Math.random() - 0.5) * 140; pos.set([x, y, z, x, y + 1.1, z], i * 6); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#b9d4ff', transparent: true, opacity: 0.55 })); rain.frustumCulled = false; g.add(rain);
    // storm cells: a dark rain curtain + a glowing catchment ring on the ground per district
    const cells = SECTOR_KEYS.map(k => { const p = this.world.points[k]; const c = new THREE.Group(); c.position.set(p.x, 0, p.z);
      const cur = new THREE.Mesh(new THREE.CylinderGeometry(16, 22, 60, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#8fb3cf', transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide })); cur.position.y = 30; c.add(cur);
      const ring = new THREE.Mesh(new THREE.RingGeometry(17, 20, 48), new THREE.MeshBasicMaterial({ color: '#45c6ff', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.3; c.add(ring);
      c.userData = { cur, ring }; g.add(c); return c; });
    this.epi = { t: 0, mode: 'rain', flash: 0, rain, cells, group: g, water: [] };
  };

  // ----------------------------------------------------------- 1) THE FIRST RAIN
  P.firstRain = async function () {
    const A = this.audio, s = this.sim;
    this.state = 'epilogue'; this.cine = true; document.body.classList.add('cine'); $('hud').style.opacity = 0; this.player.enabled = false; this.player.releaseLock();
    this.world.setInterior(false); this.inside = false;
    this.epiSetup(); const e = this.epi;
    // intro shots
    this.epiCam = null;
    A.setMood('tense');
    await this.play([
      { p: [V(-20, 6, 40), V(-18, 7, 34)], l: [V(-30, 20, 0), V(-30, 40, -20)], dur: 4.5, cap: 'Hour 72. The sky over the city turns dark.', fn: () => { e.flash = 1; A.noiseBurst(2.5, 0.35, 'lowpass', 120); } },
      { p: [V(-40, 2.2, 52), V(-40, 1.6, 50)], l: [V(-40, 0.6, 57), V(-40, 0.4, 57)], dur: 4, cap: 'The first drop hits the dry fountain. Then another.' },
      { p: [V(0, 70, 110), V(0, 85, 115)], l: [V(0, 0, 0), V(0, 0, 0)], dur: 4, cap: '<b>THE FIRST RAIN.</b> Catch it in the empty reservoirs before it floods away.', fn: () => { e.flash = 1; A.noiseBurst(2.5, 0.35, 'lowpass', 140); } },
    ], { skippable: 'all' });
    // playable minute
    this.cine = true; document.body.classList.remove('cine');
    const res = await this.rainGame();
    this.sim.rainCaught = res.caught;
    // rain clears
    e.mode = 'clear'; e.int = [0, 0, 0, 0];
    return res;
  };

  P.rainGame = function () {
    const A = this.audio, e = this.epi, C = RAIN;
    const st = { t: C.seconds, open: [false, false, false, false], tank: [0, 0, 0, 0], lost: 0, caught: 0 };
    e.int = [0, 0, 0, 0]; e.game = true; e.open = st.open;
    const el = document.createElement('div'); el.id = 'rainUI'; document.body.appendChild(el);
    el.innerHTML = `<div class="rh"><div><b class="rtt">THE FIRST RAIN</b><span>Open valves where the rain is heaviest. Pumps can run <b>${C.maxOpen}</b> valves at once.</span></div><div class="rt" id="rT">60</div></div>
      <div class="rtot"><i id="rTot"></i><em style="left:${C.goal / (C.cap * 4) * 100}%"></em></div><div class="rtl"><span id="rTotL">0 L caught</span><span>Goal ${C.goal} L: refill every district</span><span id="rLost">0 L lost to floods</span></div>
      <div class="rg">${SECTOR_KEYS.map((k, i) => `<button class="rc" data-i="${i}" id="rc${i}"><div class="rn"><kbd>${i + 1}</kbd>${SECTORS[k].name}</div><div class="ri"><span>Rain</span><b><i id="ri${i}"></i></b></div><div class="ri"><span>Reservoir</span><b><i id="rf${i}" class="f"></i></b></div><div class="rv" id="rv${i}">VALVE CLOSED</div></button>`).join('')}</div>
      <div class="raq" id="rAq">AQUA: watching the storm cells...</div>`;
    const toggle = i => {
      if (st.done) return;
      if (!st.open[i] && st.open.filter(Boolean).length >= C.maxOpen) { const j = st.open.findIndex(Boolean); st.open[j] = false; }
      st.open[i] = !st.open[i]; A.click(); if (st.open[i]) A.noiseBurst(0.4, 0.12, 'bandpass', 900);
    };
    el.querySelectorAll('.rc').forEach(b => b.onclick = () => toggle(+b.dataset.i));
    const onKey = ev => { const n = parseInt(ev.key); if (n >= 1 && n <= 4) toggle(n - 1); if (ev.code === 'Enter' && window.__rainSkip) st.t = 0; };
    addEventListener('keydown', onKey);
    window.__rain = { st, toggle };
    // storm cells: drifting intensities
    const ph = SECTOR_KEYS.map(() => Math.random() * 6), sp = SECTOR_KEYS.map(() => 0.18 + Math.random() * 0.16);
    return new Promise(resolve => {
      let last = performance.now(), aq = 0, snd = 0;
      const step = () => {
        const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now;
        st.t -= dt; const el2 = C.seconds - st.t;
        // camera: slow aerial orbit
        const ang = 1.57 + el2 * 0.008; this.camera.position.set(Math.cos(ang) * 105, 80, Math.sin(ang) * 105 - 6); this.camera.lookAt(0, -14, -6);
        const ramp = Math.min(1, el2 / 6) * (st.t < 6 ? Math.max(0.15, st.t / 6) : 1);
        for (let i = 0; i < 4; i++) e.int[i] = Math.max(0, Math.min(1, (0.55 + 0.5 * Math.sin(el2 * sp[i] + ph[i]) + 0.25 * Math.sin(el2 * 0.9 + i * 2.1)) * ramp));
        for (let i = 0; i < 4; i++) {
          const inflow = e.int[i] * C.rate * dt;
          if (st.open[i] && st.tank[i] < C.cap) { const q = Math.min(inflow, C.cap - st.tank[i]); st.tank[i] += q; st.caught += q; st.lost += inflow - q; }
          else st.lost += inflow * 0.5;
        }
        if (Math.random() < dt * 0.12) { e.flash = 1; A.noiseBurst(2, 0.3, 'lowpass', 110 + Math.random() * 60); }
        snd -= dt; if (snd < 0) { snd = 0.45; A.noiseBurst(0.9, 0.05 + 0.05 * Math.max(...e.int), 'highpass', 2400); }
        // UI
        $('rT').textContent = Math.max(0, Math.ceil(st.t));
        $('rTot').style.width = (st.caught / (C.cap * 4) * 100) + '%'; $('rTot').style.background = st.caught >= C.goal ? '#5fe08a' : '#45c6ff';
        $('rTotL').textContent = `${st.caught.toFixed(1)} L caught`; $('rLost').textContent = `${st.lost.toFixed(1)} L lost to floods`;
        for (let i = 0; i < 4; i++) { $('ri' + i).style.width = e.int[i] * 100 + '%'; $('rf' + i).style.width = st.tank[i] / C.cap * 100 + '%'; $('rc' + i).classList.toggle('on', st.open[i]); $('rc' + i).classList.toggle('full', st.tank[i] >= C.cap - 0.01); $('rv' + i).textContent = st.tank[i] >= C.cap - 0.01 ? 'RESERVOIR FULL' : st.open[i] ? 'VALVE OPEN · FILLING' : 'VALVE CLOSED'; }
        aq -= dt; if (aq < 0) { aq = 1; const order = [0, 1, 2, 3].filter(i => st.tank[i] < C.cap - 0.2).sort((a, b) => e.int[b] - e.int[a]); const best = order.slice(0, 2).map(i => `${SECTORS[SECTOR_KEYS[i]].name} (${i + 1})`); $('rAq').innerHTML = `<b>AQUA:</b> ${best.length ? `heaviest rain over ${best.join(' and ')}. Open ${best.length > 1 ? 'those valves' : 'that valve'}.` : 'every reservoir is full!'}`; }
        if (st.t <= 0 || st.caught >= C.cap * 4 - 0.05) {
          st.done = true; e.game = false; removeEventListener('keydown', onKey);
          const win = st.caught >= C.goal;
          el.innerHTML = `<div class="rres"><b>${win ? 'THE CITY CAUGHT THE FIRST RAIN' : 'THE FIRST RAIN'}</b><span>${st.caught.toFixed(1)} litres caught · ${st.lost.toFixed(1)} litres lost</span><em>${win ? 'Every district\'s reservoir has water again. Nobody has to be sacrificed.' : 'Some of it was lost, but every litre caught refills the city. Nobody has to be sacrificed.'}</em></div>`;
          A.piano(win ? [60, 64, 67, 72] : [57, 60, 64], 0.8);
          setTimeout(() => { el.remove(); resolve({ caught: st.caught, lost: st.lost, win }); }, 5500);
          return;
        }
        requestAnimationFrame(step);
      };
      step();
    });
  };

  // ------------------------------------------- helpers to place new structures
  P.epiSpot = function (cx, cz, r, n, seed = 1) {
    const out = [], W = this.world; let a = seed;
    for (let tries = 0; out.length < n && tries < n * 40; tries++) {
      a = (a * 9301 + 49297) % 233280; const ang = a / 233280 * Math.PI * 2; a = (a * 9301 + 49297) % 233280; const d = 4 + a / 233280 * r;
      const x = cx + Math.cos(ang) * d, z = cz + Math.sin(ang) * d;
      if (Math.abs(x) < 15 || Math.abs(z) < 15 || Math.abs(x) > 125 || Math.abs(z) > 125) continue;
      if (W.colliders.some(c => x > c.minX - 1.6 && x < c.maxX + 1.6 && z > c.minZ - 1.6 && z < c.maxZ + 1.6)) continue;
      if (out.some(p => Math.hypot(p[0] - x, p[1] - z) < 3.2)) continue;
      out.push([x, z]);
    }
    return out;
  };
  const mats = {};
  const M = (c, o = {}) => mats[c + JSON.stringify(o)] || (mats[c + JSON.stringify(o)] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o }));
  P.epiTank = function (x, z, s = 1) {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.1 * s, 1.1 * s, 2.2 * s, 20), M('#2f7fd1', { metalness: 0.2 })); body.position.y = 1.1 * s + 0.4; t.add(body);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.15 * s, 0.4 * s, 20), M('#1d5fa6')); cap.position.y = 2.4 * s + 0.4; t.add(cap);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4 * s, 0.4, 2.4 * s), M('#8a8f94')); base.position.y = 0.2; t.add(base);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3 * s, 8), M('#c9d3db', { metalness: 0.6 })); pipe.position.set(1.2 * s, 1.5 * s, 0); t.add(pipe);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.13 * s, 1.13 * s, 0.25, 20), M('#ffffff')); band.position.y = 1.8 * s; t.add(band);
    return t;
  };
  P.epiPit = function (x, z) {
    const t = new THREE.Group(); t.position.set(x, 0.03, z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.18, 8, 24), M('#9aa3a8')); ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; t.add(ring);
    const w = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), M('#3d8fd6', { roughness: 0.1, metalness: 0.3 })); w.rotation.x = -Math.PI / 2; w.position.y = 0.06; t.add(w);
    const grate = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), new THREE.MeshStandardMaterial({ color: '#333', wireframe: true })); grate.rotation.x = -Math.PI / 2; grate.position.y = 0.09; t.add(grate);
    return t;
  };
  P.epiTree = function (x, z, s = 1) {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.22 * s, 1.6 * s, 6), M('#6b4a2e')); tr.position.y = 0.8 * s; t.add(tr);
    const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 * s, 0), M(['#3f9e46', '#4fb04f', '#2f8a3c'][Math.floor((x * 7 + z * 3) % 3 + 3) % 3], { flatShading: true })); c1.position.y = 2.2 * s; t.add(c1);
    const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85 * s, 0), M('#5cc25c', { flatShading: true })); c2.position.set(0.4 * s, 2.9 * s, 0.2); t.add(c2);
    return t;
  };
  P.epiGrass = function (x, z, r) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshStandardMaterial({ color: '#5fae4c', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.035, z); return m;
  };
  P.epiPool = function (x, z, r, y = 0.05) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshStandardMaterial({ color: '#3a9ee0', roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.userData.ph = x + z; m.userData.y = y; this.epi.water.push(m); return m;
  };

  // ------------------------------------------------------ 2) MONTAGE  3) 2052
  P.epiMontage = async function (res) {
    const e = this.epi, g = e.group, W = this.world, A = this.audio, Pt = W.points;
    A.setMood('normal');
    const add = (o, delay = 0) => { o.scale.setScalar(0.001); g.add(o); const t0 = performance.now() + delay; const grow = () => { const k = Math.min(1, Math.max(0, (performance.now() - t0) / 900)); o.scale.setScalar(Math.max(0.001, k * k * (3 - 2 * k))); if (k < 1) requestAnimationFrame(grow); }; grow(); };
    const R = Pt.residential, H = Pt.hospital, I = Pt.industry, U = Pt.public;
    const cheer = on => { for (const n of this.npcs) if (n.kind !== 'protest' && n.kind !== 'operator' && !n.cx) n.scene = on ? { cheer: Math.random() < 0.6, stress: 0 } : null; };
    // morning after
    await this.play([
      { p: [V(-6, 3, 30), V(-4, 4, 24)], l: [V(-20, 3, 10), V(-30, 6, 0)], dur: 4.5, cap: `The morning after. ${res.win ? 'The reservoirs are full again' : 'There is water in the reservoirs again'}, and the whole city goes to work.`, fn: () => { e.calm = true; cheer(true); } },
      { p: [V(R.x + 18, 9, R.z - 14), V(R.x + 12, 7, R.z - 10)], l: [V(R.x, 2, R.z), V(R.x - 4, 2, R.z + 2)], dur: 5.5, cap: '<b>Rainwater harvesting</b> on every tower block: roofs, gutters and storage tanks.', fn: () => this.epiSpot(R.x, R.z, 18, 7, 3).forEach(([x, z], i) => add(this.epiTank(x, z, 1 + (i % 2) * 0.3), i * 250)) },
      { p: [V(U.x - 16, 6, U.z - 12), V(U.x - 10, 5, U.z - 8)], l: [V(U.x, 0, U.z), V(U.x + 2, 0, U.z + 2)], dur: 5, cap: '<b>Recharge pits</b> send the rain back into the ground instead of the drains.', fn: () => this.epiSpot(U.x, U.z, 18, 8, 7).forEach(([x, z], i) => add(this.epiPit(x, z), i * 200)) },
      { p: [V(I.x - 14, 4, I.z + 12), V(I.x - 9, 3.5, I.z + 8)], l: [V(I.x, 1, I.z), V(I.x + 2, 1, I.z - 2)], dur: 5, cap: '<b>Every leaking pipe is fixed</b>, and the factory recycles its waste-water.', fn: () => { if (this.leakEmitter) { W.stopEmitter(this.leakEmitter); this.leakEmitter = null; } this.epiSpot(I.x, I.z, 16, 4, 11).forEach(([x, z], i) => add(this.epiTank(x, z, 1.5), i * 300)); } },
      { p: [V(H.x + 16, 6, H.z + 16), V(H.x + 11, 5, H.z + 11)], l: [V(H.x, 2, H.z), V(H.x - 2, 3, H.z - 2)], dur: 5, cap: '<b>Storage tanks</b> for the hospital, the schools and the shelters. AQUA watches every litre.', fn: () => this.epiSpot(H.x, H.z, 18, 5, 17).forEach(([x, z], i) => add(this.epiTank(x, z, 1.3), i * 250)) },
    ], { skippable: 'shot' });
    this.cine = true;
    // ----------------------------------------------------- 2052
    $('fade').style.opacity = 1; await sleep(900);
    const yearCard = document.createElement('div'); yearCard.id = 'yearCard'; yearCard.innerHTML = '<b>2052</b><span>Ten years later. The same city.</span>'; document.body.appendChild(yearCard);
    await sleep(2600);
    // grow the green city
    const greens = [];
    for (const k of SECTOR_KEYS) { const p = Pt[k]; this.epiSpot(p.x, p.z, 40, 26, k.length * 13).forEach(([x, z], i) => { greens.push(this.epiTree(x, z, 0.9 + (i % 3) * 0.25)); if (i % 3 === 0) greens.push(this.epiGrass(x + 1.5, z + 1.5, 2.6 + (i % 4))); }); }
    [[-30, 30], [30, 30], [-30, -30], [30, -30], [-80, 20], [80, -20], [20, 85], [-20, -85], [90, 90], [-95, -95]].forEach(([x, z]) => { if (this.epiSpot(x, z, 6, 1, 5).length) { const [[a, b]] = this.epiSpot(x, z, 6, 1, 5); greens.push(this.epiGrass(a, b, 7)); } });
    greens.forEach(o => g.add(o));
    g.add(this.epiPool(-40, 56, 3.95, 0.5));                     // the fountain flows again
    // the cracked earth turns green, the dry riverbed becomes a river again
    W.root.traverse(o => { const P = o.geometry && o.geometry.parameters; if (!o.isMesh || !P) return;
      if (P.width === 3000) { e.ground = e.ground || { m: o.material, c: o.material.color.clone() }; o.material.color.set('#9cc27a'); }
      if (P.width === 600 && P.height === 26) { o.material = new THREE.MeshStandardMaterial({ color: '#3b93d6', roughness: 0.1, metalness: 0.3 }); }
    });
    this.epiSpot(-60, 75, 25, 1, 23).forEach(([x, z]) => g.add(this.epiPool(x, z, 9)));   // a city lake
    this.epiSpot(70, 80, 20, 1, 29).forEach(([x, z]) => g.add(this.epiPool(x, z, 7)));
    const fe = W.emitWater(V(-40, 1.6, 56.5), V(0, 3.2, 0), 70, 0.5, 60);
    e.mode = 'clear'; e.y2052 = true; cheer(true);
    this.npcs.forEach(n => { if (n.kind === 'crowd' || n.kind === 'walker' || n.kind === 'named') n.h.root.visible = true; });
    this.queue.forEach(n => n.h.root.visible = false);
    $('fade').style.opacity = 0; yearCard.classList.add('out'); setTimeout(() => yearCard.remove(), 1500);
    A.piano([60, 64, 67, 72, 76, 72, 67, 64], 0.7);
    await this.play([
      { p: [V(-20, 40, 140), V(-10, 55, 120)], l: [V(0, 0, 0), V(0, 0, -10)], dur: 6, cap: 'Green streets. Full reservoirs. Rain that is caught, stored and shared.' },
      { p: [V(-34, 3, 64), V(-36, 2.6, 61)], l: [V(-40, 1.6, 56.5), V(-40, 2.2, 56.5)], dur: 5, cap: 'The fountain where children used to play is flowing again.' },
      { p: [V(-12, 3.2, 66), V(-13, 3.4, 69)], l: [V(-26, 1.2, 76), V(-27, 1.3, 78)], dur: 5, cap: 'Nobody queues for water any more.', fn: () => { const pts = this.epiSpot(-24, 76, 8, 6, 41); this.npcs.filter(n => n.kind === 'crowd' && !n.cx && !n.sitting && !this.queue.includes(n)).slice(0, 6).forEach((n, i) => { if (pts[i]) { n.h.root.position.set(pts[i][0], 0, pts[i][1]); n.scene = { cheer: true, stress: 0 }; } }); } },
      { p: [V(60, 28, -20), V(-60, 30, -30)], l: [V(0, 0, -60), V(-20, 0, -50)], dur: 6, cap: 'The hospital, the homes, the factories and the shelters all have water.' },
    ], { skippable: 'shot' });
    this.cine = true;
    W.stopEmitter(fe);
  };

  // --------------------------------------------------------- 4) the message
  P.epiMessage = async function () {
    const m = document.createElement('div'); m.id = 'saveMsg';
    m.innerHTML = `<div><b>${SAVE_MESSAGE.split('. ')[0]}.</b><span>${SAVE_MESSAGE.split('. ').slice(1).join('. ')}</span><em>Every drop you save today is a litre someone will need tomorrow.</em></div>`;
    document.body.appendChild(m); requestAnimationFrame(() => m.classList.add('in'));
    await sleep(8500);
    m.classList.remove('in'); await sleep(1200); m.remove();
  };

  P.epilogue = async function () {
    if (window.__skipEpilogue) return null;   // automated tests of the older endings
    const res = await this.firstRain();
    await this.epiMontage(res);
    await this.epiMessage();
    this.cap(''); document.body.classList.remove('cine'); this.cine = false;
    return res;
  };
}
