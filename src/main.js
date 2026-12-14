// ============================================================================
// LAST 100 LITRES — game orchestration
// Wires: renderer/post, World, Player, NPCs, Simulation, UI, Audio, Cinematics
// ============================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { World, INTERIOR_ORIGIN, mulberry } from './world.js';
import { Player } from './player.js';
import { buildHuman, animateHuman } from './npc.js';
import { Simulation, bandOf, statusOf } from './sim.js';
import { UI, ICON } from './ui.js';
import { Audio } from './audio.js';
import { IntelAI } from './intel.js';
import { aquaWarnings, citySceneSVG } from './citypanel.js';
import { installCx } from './cxgame.js';
import { installCxUI } from './cxui.js';
import { installEpilogue, SAVE_MESSAGE } from './epilogue.js';
import { WATER, SECTORS, SECTOR_KEYS, NPCS, CROWD_OUTFITS, EVENTS, FINAL, DILEMMAS } from './config.js';

const $ = id => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const O = INTERIOR_ORIGIN;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SAVE_KEY = 'last100_save_v1', SET_KEY = 'last100_settings_v1';
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }, del(k) { try { localStorage.removeItem(k); } catch (e) { } } };

const VIGNETTE = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 0.9 }, time: { value: 0 }, red: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; uniform float time; uniform float red; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453); }
    void main(){ vec4 c=texture2D(tDiffuse,vUv); vec2 d=vUv-.5; float v=smoothstep(.85,.25,length(d)*amount);
      c.rgb*=mix(.55,1.,v); c.rgb+= (h(vUv*500.)-.5)*.035; c.rgb = mix(c.rgb, c.rgb*vec3(1.25,.75,.7), red*(1.-v*.6));
      gl_FragColor=c; }`,
};

class Game {
  constructor() {
    this.settings = Object.assign({ quality: 'medium', sens: 1, vol: 0.8, fps: false }, JSON.parse(store.get(SET_KEY) || '{}'));
    this.canvas = $('c');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: this.settings.quality !== 'low', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.settings.quality !== 'low'; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 2500);
    this.audio = new Audio(); this.audio.vol = this.settings.vol;
    this.world = new World(this.scene, this.settings.quality);
    this.sim = new Simulation();
    this.ui = new UI(this.sim, this.audio);
    this.intel = new IntelAI(); this.ui.intel = this.intel; this.intelWarned = {};
    this.intel.connect().then(ok => { const n = document.getElementById('intelNote'); if (n) n.innerHTML = this.intelNote(); });
    $('intel').onclick = () => $('intel').classList.toggle('min');
    this.player = new Player(this.camera, this.canvas, this.world.colliders, this.audio);
    this.player.sens = this.settings.sens;
    this.setupPost();
    this.state = 'menu'; this.speed = 1; this.inside = false; this.cine = null; this.t = 0;
    this.history = Object.fromEntries(SECTOR_KEYS.map(k => [k, []]));
    this.buildNPCs(); this.cxInit();
    this.bind();
    this.ui.onSpeed = s => this.setSpeed(s);
    this.sim.on((type, d) => this.onSim(type, d));
    addEventListener('resize', () => this.resize()); this.resize();
    this.clock = new THREE.Clock();
    this.frames = 0; this.fpsT = 0;
    this.renderer.setAnimationLoop(() => this.loop());
    $('loading').remove();
    this.showTitle();
  }

  // ------------------------------------------------------------ rendering
  setupPost() {
    const q = this.settings.quality;
    this.renderer.setPixelRatio(q === 'high' ? Math.min(devicePixelRatio, 2) : q === 'medium' ? Math.min(devicePixelRatio, 1.25) : 0.85);
    this.composer = null;
    if (q !== 'low') {
      const c = new EffectComposer(this.renderer);
      c.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.55, 0.5, 0.86);
      c.addPass(this.bloom); c.addPass(new OutputPass());
      this.vig = new ShaderPass(VIGNETTE); c.addPass(this.vig);
      this.composer = c;
    }
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight, false);
    if (this.composer) { this.composer.setSize(innerWidth, innerHeight); }
  }

  // ------------------------------------------------------------------ NPCs
  buildNPCs() {
    this.npcs = []; const R = mulberry(99);
    const add = (def, x, z, yaw = 0, o = {}) => {
      const h = buildHuman(def, R); h.root.position.set(x, 0, z); h.root.rotation.y = yaw;
      if (o.interior) this.world.interior.add(h.root); else this.scene.add(h.root);
      if (this.settings.quality !== 'high') h.root.traverse(m => { if (m.isMesh) m.castShadow = false; });
      const n = { h, def, home: V(x, 0, z), yaw, ...o }; if (def.carry === 'sign') h.signArm = true;
      this.npcs.push(n); return n;
    };
    // named characters
    const spots = { menon: [-58, -60, 0.3], priya: [-36, -50.5, 0.6], rao: [-67, -60, -0.2], lakshmi: [-58, 46, 0.2], aarav: [-57, 46.8, 0.1], iyer: [-64.5, 47, 0.3], kapoor: [38, -70, 0.6], ravi: [56, -36.5, 0.4], singh: [44, 20, -0.4], das: [60, 60.5, -0.3], malhotra: [70, 82, 0.1] };
    this.named = {};
    for (const def of NPCS) { const [x, z, y] = spots[def.id]; const n = add({ ...def, carry: def.id === 'aarav' ? 'bottle' : null }, x, z, y, { npc: def, kind: 'named' }); this.named[def.id] = n;
      this.world.interact({ id: 'npc-' + def.id, get pos() { return n.h.root.position.clone().setY(1.5); }, r: 3, label: 'Talk to ' + def.name, key: 'npc', npc: def }); }
    // distribution queue (length grows as residential stability falls)
    this.queue = [];
    for (let i = 0; i < 13; i++) this.queue.push(add({ outfit: CROWD_OUTFITS[i % 8], carry: 'bucket', female: i % 3 === 0 }, -24 + (R() - 0.5) * 0.6, 70.5 + i * 1.15, Math.PI, { kind: 'crowd', sector: 'residential' }));
    // hospital families + patients
    for (let i = 0; i < 7; i++) add({ outfit: i < 3 ? 'patient' : CROWD_OUTFITS[i], female: i % 2 === 0 }, -60 + (R() - 0.5) * 12, -55 + R() * 5, R() * 6, { kind: 'crowd', sector: 'hospital', sitting: i < 3 });
    add({ outfit: 'nurse', female: true }, -40, -44, 1.2, { kind: 'crowd', sector: 'hospital' });
    add({ outfit: 'doctor' }, -31, -52, -0.6, { kind: 'crowd', sector: 'hospital' });
    // shelter (residential) families
    for (let i = 0; i < 6; i++) add({ outfit: ['saree', 'elder', 'child', 'kurta', 'casual2', 'child'][i], carry: i % 2 ? 'bucket' : null, child: i === 2 || i === 5 }, -66 + R() * 9, 44 + R() * 4, R() * 6, { kind: 'crowd', sector: 'residential', sitting: i === 1 });
    // workers
    this.workers = [];
    for (let i = 0; i < 7; i++) this.workers.push(add({ outfit: 'worker' }, 40 + R() * 40, -48 + R() * 10, R() * 6, { kind: 'crowd', sector: 'industry', path: [V(30 + R() * 10, 0, -40), V(70 + R() * 20, 0, -44), V(60 + R() * 10, 0, -66)] }));
    // public shelter
    for (let i = 0; i < 6; i++) add({ outfit: CROWD_OUTFITS[(i + 3) % 8], female: i % 2 === 1 }, 78 + R() * 18, 40 + R() * 14, R() * 6, { kind: 'crowd', sector: 'public', sitting: i % 3 === 0 });
    add({ outfit: 'fire' }, 50, 18, 0.3, { kind: 'crowd', sector: 'public' });
    add({ outfit: 'police', female: false }, 22, 62, 1.2, { kind: 'crowd', sector: 'public' });
    // pedestrians on loops
    const loops = [[V(-11.5, 0, -100), V(-11.5, 0, 100)], [V(11.5, 0, 100), V(11.5, 0, -100)], [V(-100, 0, 11.5), V(100, 0, 11.5)], [V(100, 0, -11.5), V(-100, 0, -11.5)]];
    for (let i = 0; i < 10; i++) { const L = loops[i % 4]; const t = R(); const p = L[0].clone().lerp(L[1], t); add({ outfit: CROWD_OUTFITS[i % 8], carry: i % 3 === 0 ? 'bucket' : null }, p.x, p.z, 0, { kind: 'walker', path: L, pi: 1, speed: 1.1 + R() * 0.5, sector: 'residential' }); }
    // protesters (hidden until a protest)
    this.protesters = [];
    for (let i = 0; i < 14; i++) { const n = add({ outfit: CROWD_OUTFITS[i % 8], carry: i % 2 ? 'sign' : null, female: i % 3 === 0 }, -40, 30, 0, { kind: 'protest', sector: 'residential' }); n.h.root.visible = false; n.slot = V(-9 + (i % 7) * 2.6, 0, 7 + Math.floor(i / 7) * 2.4); this.protesters.push(n); }
    this.world.interact({ id: 'protest', get pos() { return V(-2, 1.5, 7); }, r: 6, label: 'Address the protesters', key: 'protest', enabled: () => this.sim.isActive('protest') });
    // command-room operators (sitting)
    for (const [x, z, r] of [[-8.3, -4.4, Math.PI / 2], [-8.3, 7.6, Math.PI / 2], [8.3, 4.4, -Math.PI / 2]]) add({ outfit: ['suit', 'admin', 'police', 'casual3', 'manager'][Math.floor(R() * 5)] }, x, z, r, { kind: 'operator', interior: true, sitting: true });
  }

  updateNPCs(dt) {
    const pp = this.player.pos, cam = this.camera.position;
    const S = this.sim.sec;
    const qn = Math.round(5 + (100 - S.residential.stab) / 100 * 8);
    this.queue.forEach((n, i) => n.h.root.visible = i < qn || this.cine);
    const working = S.industry.prod > 35 && this.sim.hour >= S.industry.shutdownUntil;
    const protest = this.sim.isActive('protest');
    for (const n of this.npcs) {
      const root = n.h.root;
      if (n.kind === 'protest') {
        if (protest && !root.visible) { root.visible = true; root.position.set(-30 + Math.random() * 6, 0, 30 + Math.random() * 10); }
        if (!protest && root.visible && !n.leaving) { n.leaving = true; }
        if (!root.visible) continue;
        const target = n.leaving ? V(-40, 0, 30) : n.slot;
        const moving = this.moveTo(n, target, dt, 2.2);
        if (!moving && n.leaving) { root.visible = false; n.leaving = false; }
        if (!moving && !n.leaving) root.rotation.y = Math.atan2(0 - root.position.x, -12 - root.position.z);
        animateHuman(n.h, this.t, dt, { walking: moving, cheer: !moving && !n.h.signArm && Math.sin(this.t * 0.7 + n.h.phase) > 0.3, stress: 0 });
        if (n.h.signArm) n.h.arms[1].rotation.x = -2.6 + Math.sin(this.t * 3 + n.h.phase) * 0.15;
        continue;
      }
      if (!root.visible) continue;
      const wp = n.interior ? root.getWorldPosition(new THREE.Vector3()) : root.position;
      const dist = wp.distanceTo(cam);
      const far = dist > 62 && !this.cine; n.h.body.visible = !far; if (far) continue;
      let walking = false, talking = false, lookYaw = 0, cheer = false;
      const stress = n.sector ? Math.max(0, (50 - S[n.sector].stab) / 50) : 0;
      if (n.kind === 'walker' && !this.cine) {
        const tgt = n.path[n.pi];
        if (!this.moveTo(n, tgt, dt, n.speed)) n.pi = (n.pi + 1) % n.path.length; walking = true;
      } else if (n.path && n.kind === 'crowd') {
        if (working) { if (n.pi == null) n.pi = 0; if (!this.moveTo(n, n.path[n.pi], dt, 1.2)) n.pi = (n.pi + 1) % n.path.length; walking = true; }
        else { walking = this.moveTo(n, V(22 + (n.home.x % 6), 0, -40 + (n.home.z % 4)), dt, 1.2); }
      }
      if (n.scene) { talking = n.scene.talking; cheer = n.scene.cheer; walking = false; }
      else if (n.kind === 'named' && !this.cine) {
        const d = root.position.distanceTo(pp);
        talking = this.talkingTo === n;
        if (d < 7) { const want = Math.atan2(pp.x - root.position.x, pp.z - root.position.z); let dy = want - root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); root.rotation.y += dy * Math.min(1, dt * 3); }
      }
      animateHuman(n.h, this.t, dt, { walking, talking, stress: n.scene ? n.scene.stress ?? stress : stress, lookYaw, sitting: n.sitting && !walking, cheer });
    }
    // keep the player from walking through characters
    if (!this.inside) for (const n of this.npcs) {
      const r = n.h.root; if (!r.visible || n.interior) continue;
      const dx = pp.x - r.position.x, dz = pp.z - r.position.z, d = Math.hypot(dx, dz);
      if (d < 0.7 && d > 0.001) { pp.x = r.position.x + dx / d * 0.7; pp.z = r.position.z + dz / d * 0.7; }
    }
  }
  moveTo(n, target, dt, speed) {
    const p = n.h.root.position; const dx = target.x - p.x, dz = target.z - p.z; const d = Math.hypot(dx, dz);
    if (d < 0.3) return false;
    const st = Math.min(d, speed * dt); p.x += dx / d * st; p.z += dz / d * st;
    const want = Math.atan2(dx, dz); let dy = want - n.h.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); n.h.root.rotation.y += dy * Math.min(1, dt * 6);
    return true;
  }

  // ------------------------------------------------------------- input
  bind() {
    addEventListener('keydown', e => {
      if (e.code === 'Enter' || (e.code === 'Space' && this.cine)) { if (this.cine) { this.cineSkip = true; e.preventDefault(); return; } }
      if (this.state === 'menu') return;
      if (e.code === 'Escape') {
        if (this.ui.dlgOpen) { this.endDialogue(); return; }
        if (this.ui.modalOpen && !this.lockModal) { this.ui.close(); return; }
        if (this.state === 'play' && !this.cine && !this.ui.modalOpen) { this.pauseMenu(); return; }
      }
      if (this.ui.dlgOpen) { const k = parseInt(e.key); if (k >= 1 && this.ui.dlgOpts && this.ui.dlgOpts[k - 1]) this.ui.dlgOpts[k - 1].fn(); return; }
      if (this.ui.modalOpen || this.cine || this.state !== 'play') return;
      if (e.code === 'KeyE') this.interact();
      if (e.code === 'KeyI' || e.code === 'F2') { e.preventDefault(); $('intel').classList.toggle('min'); }
      if (e.code === 'KeyM' || e.code === 'Tab') { e.preventDefault(); this.openModal(() => this.ui.map(this.inside ? V(999, 0, 0) : this.player.pos)); }
      if (e.code === 'Digit1') this.setSpeed(1); if (e.code === 'Digit2') this.setSpeed(2); if (e.code === 'Digit3') this.setSpeed(4); if (e.code === 'Digit4') this.setSpeed(8); if (e.code === 'Digit5') this.setSpeed(16);
      if (e.code === 'KeyP') this.setSpeed(this.speed === 0 ? (this.lastSpeed || 1) : 0);
    });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.state === 'play' && !this.ui.modalOpen && !this.ui.dlgOpen && !this.cine && !this.player.lockFailed) this.ui.hint('Click to look around');
      else this.ui.hint('');
    });
  }
  setSpeed(s) { if (s > 0) this.lastSpeed = s; this.speed = s; }
  openModal(fn) {
    this.player.enabled = false; this.player.releaseLock(); fn();
    const prev = this.ui.onClose;
    this.ui.onClose = () => { prev && prev(); this.afterModal(); };
  }
  afterModal() {
    if (this.state !== 'play' || this.cine) return;
    this.player.enabled = true;
    if (!this.player.lockFailed) this.player.requestLock();
  }

  // --------------------------------------------------------- interaction
  currentInteractable() {
    const cam = this.camera.position, fw = this.player.forward();
    let best = null, bs = 1e9;
    for (const it of this.world.interactables) {
      if (it.enabled && !it.enabled()) continue;
      const p = it.pos; const d = p.distanceTo(cam); if (d > it.r + 1.5) continue;
      const flat = Math.hypot(p.x - cam.x, p.z - cam.z); if (flat > it.r) continue;
      const dir = p.clone().sub(cam).normalize(); const dot = dir.dot(fw);
      if (dot < 0.55 && flat > 1.6) continue;
      const score = flat - dot * 2;
      if (score < bs) { bs = score; best = it; }
    }
    return best;
  }
  interact() {
    const it = this.currentInteractable(); if (!it) return;
    const s = this.sim;
    switch (it.key) {
      case 'door': return this.enterHQ();
      case 'exit': return this.exitHQ();
      case 'terminal': case 'monitor': {
        const apply = v => { const r = s.applyAllocation(v); if (r.ok) this.afterAllocation(); return r; };
        return this.openModal(() => this.ui.cityPanel(apply, { title: it.key === 'monitor' ? 'WATER NETWORK MONITOR' : 'CITY CONTROL PANEL', openSliders: () => this.ui.dashboard(apply) }));
      }
      case 'map': return this.openModal(() => this.ui.map(V(999, 0, 0)));
      case 'time': return this.openModal(() => this.ui.timeControl(this.speed, sp => this.setSpeed(sp)));
      case 'ops': return this.openModal(() => this.ui.emergencyOps());
      case 'investigate': return this.openModal(() => this.ui.investigation('case', { choosePath: id => this.cxChoosePath(id) }));
      case 'cx': return this.cxAct(it.act);
      case 'cxnpc': return this.cxTalk(it.npc);
      case 'advisor': return this.openModal(() => this.ui.advisor());
      case 'log': return (this.sim.cx.flags.interceptReady || this.sim.cx.flags.broadcastPending) ? this.cxComms() : this.openModal(() => this.ui.log());
      case 'npc': return this.startDialogue(it.npc);
      case 'protest': {
        s.resolveEvent('protest');
        this.ui.bark('Commander', s.trust.residents >= 40 ? '"I hear you. Every litre is accounted for, and I will not abandon this city." The crowd slowly disperses.' : '"Please, go home. We are doing everything we can." Boos. Some leave, many stay angry.');
        return;
      }
      case 'tanker': {
        const broke = s.isActive('tanker_breakdown');
        return this.openModal(() => this.ui.info('EMERGENCY WATER TANKER', broke ? 'BROKEN DOWN — residential deliveries crippled' : 'The city\'s last reserve', [
          ['Unallocated in tank', `${s.reserve.toFixed(1)} L`], ['Sealed (Protocol 72-5)', `${s.sealed} L`], ['Water left in the whole city', `${s.cityWater.toFixed(1)} L`], ['Condition', broke ? '<span class="st-critical">Axle failure</span>' : 'Operational']],
          broke ? [{ label: 'Dispatch repair crew', primary: true, fn: () => { s.resolveEvent('tanker_breakdown'); this.ui.alert('Tanker Repaired', 'Residential deliveries are back at full efficiency.', 'ok'); } }] : []));
      }
      case 'pipeline': {
        const leak = s.isActive('pipeline_leak');
        return this.openModal(() => this.ui.info('INDUSTRIAL DISTRIBUTION MAIN', leak ? 'LEAKING — water is being lost every hour' : 'Joint inspection', [
          ['Status', leak ? '<span class="st-critical">Active leak · 0.35 L/h</span>' : (s.hour < s.leakImmuneUntil ? '<span class="st-stable">Reinforced</span>' : 'Holding')], ['Industrial infrastructure', `${Math.round(s.sec.industry.infra)}%`], ['Total lost to leaks', `${s.lost.toFixed(1)} L`]],
          leak ? [{ label: 'Repair the pipeline', primary: true, fn: () => { s.resolveEvent('pipeline_leak'); this.ui.alert('Leak Repaired', 'The industrial main is sealed. No more water lost.', 'ok'); } }] : []));
      }
      case 'inspect': case 'building': return this.inspect(it);
    }
  }
  inspect(it) {
    const s = this.sim, k = it.sector, x = s.sec[k], cfg = SECTORS[k];
    const flavour = { hospTank: 'Hospital water storage tank', tower: x.store < 3 ? 'The tower is bone dry. Rust flakes fall when you knock on the legs.' : 'A few litres slosh at the bottom of the tank.', fountain: 'The basin has cracked into tiles of dust. Children used to play here.', distrib: `${Math.round(5 + (100 - x.stab) / 100 * 8)} people queue with empty containers.`, fireTank: x.stab < 40 ? 'The gauge needle rests on empty.' : 'Enough for one call-out, maybe two.', control: `Production lines at ${Math.round(x.prod)}%. ${x.prod < 30 ? 'Most machines are cold.' : 'Machinery hums at reduced load.'}`, hospDoor: 'Corridors full of patients on mattresses. A whiteboard reads: WATER — RATION 1 CUP / PATIENT.', shelterDoor: 'Families sleep on mats. Empty bottles stacked by the door.', pubShelter: 'Canvas cots, a single water drum, a queue that never ends.', muni: 'Clerks working by torchlight. Ration cards stacked to the ceiling.' }[it.id] || '';
    const tr = s.trust[cfg.trust];
    const extra = tr >= 65 ? 'Staff here cooperate fully and share information.' : tr < 35 ? 'People avoid eye contact. Cooperation is minimal.' : 'People are cautious but cooperative.';
    this.openModal(() => this.ui.info(it.label.replace(/^(Inspect|Check|Enter|Visit|Access) (the )?/i, '').toUpperCase(), flavour, [
      ['Sector', cfg.district], ['Water remaining in sector store', `${x.store.toFixed(1)} L`], ['Supply vs demand', `<span class="st-${statusOf(x.ratio * 100)}">${Math.round(x.ratio * 100)}%</span>`], ['Stability', `<span class="st-${statusOf(x.stab)}">${Math.round(x.stab)}%</span>`], ['Infrastructure condition', `<span class="st-${statusOf(x.infra)}">${Math.round(x.infra)}%</span>`], ...(k === 'industry' ? [['Productivity / employment', `${Math.round(x.prod)}%`]] : []), ['Trust in the commander', `${Math.round(tr)}/100 — ${extra}`]]));
  }

  enterHQ() {
    this.transition(() => {
      this.inside = true; this.world.setInterior(true);
      this.player.teleport(this.world.points.interiorSpawn, 0);
      if (!this.sim.started) { this.ui.objective('Open the City Control Panel (terminal ahead, or the network monitor on your right) and allocate the water.'); setTimeout(() => this.ui.bark('AQUA', 'Welcome, Commander. Every sector is dry. Open the control panel ahead, or the network monitor on your right, and tap the buildings to send water.'), 900); }
    });
    setTimeout(() => this.aquaWarn(2, true), 1200);
  }
  exitHQ() {
    this.transition(() => { this.inside = false; this.world.setInterior(false); this.player.teleport(this.world.points.hqDoor.clone().add(V(0, 0, 1.5)), Math.PI); this.save(); });
  }
  async transition(fn) {
    this.player.enabled = false; $('fade').style.opacity = 1; await sleep(650); fn(); this.audio.noiseBurst(0.6, 0.15, 'lowpass', 300); await sleep(250); $('fade').style.opacity = 0; if (this.state === 'play' && !this.cine && !this.ui.modalOpen) this.player.enabled = true;
  }
  afterAllocation() {
    if (this.firstAllocDone) { this.ui.alert('Redistribution Confirmed', 'Water flows have been re-routed.', 'info', 4500); return; }
    this.firstAllocDone = true;
    this.ui.alert('Allocation Confirmed', 'The 72-hour clock is running. Keep the city alive.', 'ok');
    setTimeout(() => this.ui.bark('AQUA', 'Allocation logged. Visit the districts, speak to people, and return here to rebalance water. Press 1 to 5 to change simulation speed (1x, 2x, 4x, 8x, 16x).'), 1500);
  }

  // -------------------------------------------------------------- dialogue
  startDialogue(npc) {
    const s = this.sim, n = this.named[npc.id]; this.talkingTo = n;
    this.player.enabled = false; this.player.releaseLock();
    n.visits = (n.visits || 0) + 1;
    const lineOf = () => { const st = s.npcState(npc); const arr = npc.lines[st.band]; n.li = ((n.li ?? n.visits) + 1); return arr[n.li % arr.length]; };
    const api = {};
    const opts = () => {
      const st = s.npcState(npc); const o = [];
      o.push({ label: 'How are things here?', fn: () => api.render(lineOf() + (s.hour > 48 && Math.random() < 0.5 ? ' And it gets worse every hour.' : ''), opts()) });
      o.push({ label: 'What do you think of my decisions?', fn: () => api.render(this.reactionLine(npc), opts()) });
      if (!s.promises.some(p => p.npc === npc.id) && s.started && !s.finalTriggered) o.push({ label: `I promise more water for ${SECTORS[npc.sector].name} within 12 hours.`, fn: () => { s.promise(npc); this.audio.confirm(); api.render(st.trust >= 35 ? 'I will hold you to that, Commander. Please don\'t make me regret believing you.' : 'Promises. We have heard promises before. We will see.', opts()); } });
      if (npc.tip && !s.tipsUsed[npc.id]) o.push({ label: 'Is there anything I should know?', fn: () => {
        if (s.trust[npc.trust] >= npc.tip.minTrust) { const t = s.useTip(npc); this.ui.alert('Trust Pays Off', `${npc.name.split(' ').slice(-1)[0]} shared information. Effect applied.`, 'ok'); api.render(t, opts()); }
        else api.render(s.trust[npc.trust] < 35 ? 'Why would I help you? You have done nothing for us.' : 'I don\'t know you well enough yet, Commander. Show us you care first.', opts());
      } });
      o.push({ label: 'Goodbye.', fn: () => this.endDialogue() });
      return o;
    };
    api.start = () => {
      const st = s.npcState(npc);
      if (st.trust < 22) { api.render(npc.refuse, [{ label: 'Leave.', fn: () => this.endDialogue() }]); return; }
      api.render(lineOf(), opts());
    };
    this.ui.dialogue(npc, api);
  }
  reactionLine(npc) {
    const s = this.sim;
    const keys = Object.keys(npc.react || {}).filter(f => s.flags[f]);
    if (keys.length) return npc.react[keys[keys.length - 1]];
    const t = s.trust[npc.trust];
    if (!s.started) return 'You haven\'t done anything yet, Commander. Everyone is waiting for the allocation.';
    if (t >= 65) return 'You have been fair with us. People notice that.';
    if (t >= 40) return 'Some of your choices I understand. Some I don\'t. That is the job, I suppose.';
    return 'Honestly? It feels like you have forgotten we exist.';
  }
  endDialogue() { this.ui.closeDialogue(); this.talkingTo = null; this.afterModal(); }

  // ------------------------------------------------------- simulation hooks
  onSim(type, d) {
    if (type.startsWith('cx')) return this.cxOnSim(type, d);
    if (type === 'event') {
      const ev = d.ev; const bad = !(ev.reserve);
      this.ui.alert(ev.title.toUpperCase(), ev.text + (ev.resolve ? ` <b>${ev.resolve.label} on site.</b>` : ''), bad ? (ev.resolve || ev.stab ? 'crit' : 'warn') : 'ok', 9000);
      if (d.id === 'pipeline_leak') this.leakEmitter = this.world.emitWater(this.world.points.leak.clone().add(V(0, 0, 0.7)), V(0.6, 2.5, 2.4), 60, 1.2);
      if (d.id === 'protest') this.audio.siren(0.08);
    }
    if (type === 'eventEnd' && d.id === 'pipeline_leak' && this.leakEmitter) { this.world.stopEmitter(this.leakEmitter); this.leakEmitter = null; }
    if (type === 'alert') this.ui.alert(d.title, d.text, d.sev);
    if (type === 'dilemma') this.pendingDilemma = d;
    if (type === 'final') this.pendingFinal = true;
    if (type === 'end') this.pendingEnd = d;
    if (type === 'tick') {
      const h = Math.floor(this.sim.hour);
      if (h !== this.lastHistH) { this.lastHistH = h; for (const k of SECTOR_KEYS) this.history[k].push(this.sim.sec[k].stab); if (h % 6 === 0) this.save(); if (h % 3 === 0) this.intelCheck(); }
    }
  }
  // AQUA AI warnings: active from the very start (before allocation too)
  aquaWarn(n = 1, force = false) {
    if (this.state !== 'play' || this.cine) return;
    const s = this.sim; this.aquaSeen = this.aquaSeen || {};
    const now = s.started ? s.hour : performance.now() / 1000;
    const gap = s.started ? 6 : 40;
    const ws = aquaWarnings(s).filter(w => w.k && w.sev !== 'info' && (force || !(this.aquaSeen[w.k + w.title] > now)));
    ws.slice(0, n).forEach((w, i) => { this.aquaSeen[w.k + w.title] = now + gap; setTimeout(() => this.ui.alert('AQUA · AI WARNING · ' + w.title, w.text, w.sev === 'crit' ? 'crit' : 'warn', 8000), i * 1400); });
  }
  intelCheck() {
    if (this.state !== 'play') return;
    if (!this.intel.connected) return this.aquaWarn(1);
    const s = this.sim;
    this.intel.forecast(s).then(f => {
      if (!f) return;
      for (const k of SECTOR_KEYS) {
        const b = f.by[k];
        if (b.now >= 35 && b.h12 < 35 && !(this.intelWarned[k] > s.hour)) {
          this.intelWarned[k] = s.hour + 12;
          this.ui.alert('AQUA · INTEL AI PREDICTION', `${SECTORS[k].name} is forecast to drop from ${Math.round(b.now)}% to ${Math.round(b.h12)}% within 12 hours. Consider reallocating. <span class="fc">OpenVINO on ${f.device} · ${f.ms.toFixed(1)} ms</span>`, 'warn', 9000);
          return;
        }
      }
      this.aquaWarn(1);
    });
  }
  intelNote() {
    const I = this.intel;
    return I.connected ? `<b style="color:#00c7fd">Intel AI connected</b> · AQUA runs on ${I.status.device_name} via OpenVINO` : 'Intel AI server offline · AQUA uses rule-based analysis. Run <b>START_LAST100.bat</b> to enable OpenVINO.';
  }
  drawIntel() {
    const I = this.intel, el = $('intel'); if (!el) return;
    el.classList.toggle('on', I.connected);
    if (!I.connected) { el.innerHTML = `<div class="t"><span class="dot"></span>AQUA · RULE-BASED</div><div style="color:var(--mute)">Intel AI server offline. Start it for OpenVINO forecasts.</div><div class="kv" style="display:grid"><span>FPS</span><b>${Math.round(this.fps || 0)}</b></div>`; return; }
    const st = I.status, f = st.forecast, l = st.llm;
    el.innerHTML = `<div class="t"><span class="dot"></span>INTEL OPENVINO · ${st.device}</div><div style="color:#cfe;font-size:11.5px">${st.device_name}</div>
      <div class="kv" style="display:grid"><span>Forecast model latency</span><b>${f.last_ms.toFixed(2)} ms</b><span>Avg latency · inferences</span><b>${f.avg_ms.toFixed(2)} ms · ${f.calls}</b><span>Forecast error (vs naive)</span><b>${st.model.val_mae_points ? st.model.val_mae_points[0].toFixed(1) + ' / ' + st.model.naive_mae_points[0].toFixed(1) + ' pts' : '-'}</b>
      <span>Language model</span><b>${l.status === 'ready' ? l.model + ' · ' + l.device : l.status}</b>${l.calls ? `<span>LLM speed · last reply</span><b>${l.tokens_per_s} tok/s · ${(l.last_ms / 1000).toFixed(1)} s</b>` : ''}
      ${st.bench && st.bench.length ? `<span>Plan optimiser (${(st.opt_plans || 2048).toLocaleString()} plans)</span><b>${st.bench.map(b => b.id + ' ' + b.ms.toFixed(2) + ' ms').join(' · ')}</b>` : ''}
      <span>Game FPS · frame time</span><b>${Math.round(this.fps || 0)} · ${(1000 / Math.max(1, this.fps || 1)).toFixed(1)} ms</b><span>OpenVINO</span><b>${st.openvino.split('-')[0]}</b></div>`;
  }

  async showDilemma(d) {
    this.player.enabled = false; this.player.releaseLock(); this.lockModal = true;
    this.audio.radio(1.4); this.audio.alert('crit'); this.world.alarmLevel = 0.9;
    await sleep(600);
    this.ui.decision(d, o => {
      this.lockModal = false; this.world.alarmLevel = 0.3;
      this.sim.chooseDilemma(d, o); this.audio.confirm();
      const ppl = d.npcs.map(id => NPCS.find(n => n.id === id));
      const line = ppl.map(p => p.react && p.react[o.flag] ? { who: p.name, t: p.react[o.flag] } : null).find(Boolean);
      this.ui.alert('DECISION LOGGED', `${d.title} — ${o.label}.`, 'info', 6000);
      if (line) setTimeout(() => this.ui.bark(line.who + ' (radio)', line.t), 800);
      this.afterModal();
    });
  }

  // ------------------------------------------------------------ cinematics
  // shot: {p:[from,to], l:[from,to], dur, cap, who, fn}
  async play(shots, { skippable = 'all' } = {}) {
    this.cine = true; this.cineSkip = false; document.body.classList.add('cine');
    $('hud').style.opacity = 0; this.player.enabled = false; this.player.releaseLock();
    $('skip').classList.remove('hidden'); $('skip').innerHTML = skippable === 'all' ? 'Press <kbd>Enter</kbd> to skip' : 'Press <kbd>Enter</kbd> to continue';
    for (const sh of shots) {
      if (this.cineSkip && skippable === 'all') break;
      this.cineSkip = false;
      sh.fn && sh.fn();
      this.cap(sh.cap, sh.who);
      const t0 = performance.now(); const dur = sh.dur * 1000;
      await new Promise(res => {
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / dur); const e = k * k * (3 - 2 * k);
          const p = sh.p[0].clone().lerp(sh.p[1] || sh.p[0], e), l = sh.l[0].clone().lerp(sh.l[1] || sh.l[0], e);
          this.camera.position.copy(p); this.camera.lookAt(l);
          sh.each && sh.each(k);
          if (k >= 1 || this.cineSkip) return res();
          requestAnimationFrame(step);
        };
        step();
      });
    }
    this.cap('');
    $('skip').classList.add('hidden');
    document.body.classList.remove('cine'); this.cine = false;
  }
  cap(text, who) { $('caption').innerHTML = text ? (who ? `<span class="who">${who}</span>` : '') + text : ''; }
  endCine() { $('hud').style.opacity = 1; }

  async opening() {
    const tk = this.world.tanker; const A = this.audio;
    this.sim.hour = 0;
    await this.play([
      { p: [V(-160, 70, 160), V(-90, 45, 120)], l: [V(0, 0, 0), V(0, 10, 0)], dur: 6.5, cap: '2042. After years of drought, groundwater depletion and failing infrastructure, the city\'s water supply has collapsed.', fn: () => { tk.position.set(11, 0, 130); } },
      { p: [V(-30, 2.2, 66), V(-34, 3, 64)], l: [V(-40, 0.5, 56), V(-60, 14, 64)], dur: 5.5, cap: 'Fountains have turned to dust. Water towers stand empty.' },
      { p: [V(-40, 4, -40), V(-46, 6, -46)], l: [V(-62, 4, -64), V(-62, 8, -70)], dur: 5, cap: 'Hospitals are struggling to operate. Factories are shutting down. Families are searching for drinking water.' },
      { p: [V(22, 3, 70), V(20, 4, 30)], l: [V(11, 2, 90), V(11, 2, 10)], dur: 7, cap: 'The government has delivered one emergency reserve. Exactly <b>100 litres</b>.', fn: () => A.truck(8), each: k => { tk.position.z = 130 - (130 - 4) * Math.min(1, k * 1.05); } },
      { p: [V(4, 1.7, 18), V(2, 1.7, 15)], l: [V(11, 2.2, 4), V(0, 3, -12)], dur: 5.5, cap: 'You are the <b>Emergency City Water Commander</b>. Distribute it across hospitals, homes, industry and public services.', fn: () => tk.position.set(11, 0, 4) },
      { p: [V(0, 1.7, 15), V(0, 1.7, 14)], l: [V(0, 2.5, -12), V(0, 2.5, -12)], dur: 4.5, cap: 'Keep the city alive for 72 hours. You cannot save everyone.', fn: () => { $('titlecard').style.opacity = 1; } },
    ]);
    tk.position.set(11, 0, 4);
    $('titlecard').style.opacity = 0;
  }

  // ---------------------------------------------------- THE FINAL 5 LITRES
  async finalSequence() {
    const s = this.sim, A = this.audio, W = this.world;
    this.ui.closeDialogue(); if (this.ui.modalOpen) { this.ui.onClose = null; this.ui.close(); }
    this.state = 'final'; A.setMood('final');
    W.alarmLevel = 1; W.setInterior(true); this.inside = true;
    this.screenAlert = true;
    const m = this.named.menon, p = this.named.priya, l = this.named.lakshmi, a = this.named.aarav, iy = this.named.iyer;
    // stage the scenes
    m.h.root.position.set(-62, 0, -60.5); m.h.root.rotation.y = 0.05; p.h.root.position.set(-59.5, 0, -61.5); p.h.root.rotation.y = -0.4;
    l.h.root.position.set(-62, 0, 45.6); l.h.root.rotation.y = 0; a.h.root.position.set(-61.25, 0, 46); a.h.root.rotation.y = -0.3; iy.h.root.position.set(-63.5, 0, 45.9); iy.h.root.rotation.y = 0.35;
    this.npcs.filter(n => n.kind === 'crowd' && n.sector === 'residential' && !this.queue.includes(n)).forEach((n, i) => { n.h.root.position.set(-67 + i * 1.6, 0, 42.6 + (i % 2) * 0.6); n.h.root.rotation.y = 0.1; n.sitting = i % 3 === 1; });
    if (!this.cineLight) { this.cineLight = new THREE.PointLight('#ffd6a8', 0, 14, 1.5); this.scene.add(this.cineLight); }
    const light = (pos, col, i) => { this.cineLight.position.copy(pos); this.cineLight.color.set(col); this.cineLight.intensity = i; };
    const hospGrade = s.trust.medical, resGrade = s.trust.residents;
    await this.play([
      { p: [V(O.x, 2.2, 5), V(O.x, 2.6, 0)], l: [V(O.x, 4, -12), V(O.x, 4, -12)], dur: 5, cap: '<b style="color:#ff6a5a">EMERGENCY CALLS INCOMING.</b> HOSPITAL: CRITICAL WATER SHORTAGE · RESIDENTIAL SHELTER: CRITICAL WATER SHORTAGE', fn: () => { A.alert('crit'); A.radio(2); } },
      { p: [V(O.x + 3, 1.8, -2), V(O.x + 1.5, 1.6, -4)], l: [V(O.x, 2.4, -7), V(O.x, 2.2, -7)], dur: 5, who: 'EMERGENCY RADIO', cap: '"Command, this is City General. We are down to our last reserve..." — "Command, Gandhi Nagar shelter. We have children here. Please respond..."', fn: () => { A.radio(3); A.heartbeat(6); } },
      { p: [V(-61.3, 1.65, -57.2), V(-61.6, 1.66, -58.4)], l: [V(-62, 1.62, -60.5), V(-62, 1.64, -60.5)], dur: 7, who: 'DR. ARJUN MENON', cap: '"Commander, we need those five litres. I cannot guarantee what happens if we lose our remaining supply."', fn: () => { W.setInterior(false); this.inside = false; light(V(-60.5, 2.6, -57.5), '#cfe2ff', 14); m.scene = { talking: true, stress: 0.6 }; p.scene = { talking: false, stress: 0.8 }; } },
      { p: [V(-60.2, 1.4, 49.3), V(-61, 1.35, 48.6)], l: [V(-63.4, 1.3, 45.9), V(-62.8, 1.3, 45.9)], dur: 5.5, who: 'MR. VENKAT IYER', cap: '"I am an old man, Commander. Give it to the children. Not to me — to them."', fn: () => { m.scene = null; light(V(-61, 2.8, 48.5), '#ffcf98', 14); iy.scene = { talking: true, stress: 0.7 }; l.scene = { stress: 0.9 }; a.scene = { stress: 1 }; } },
      { p: [V(-61.6, 1.45, 48.4), V(-61.85, 1.5, 47.6)], l: [V(-62, 1.45, 45.6), V(-62, 1.5, 45.6)], dur: 7, who: 'LAKSHMI DEVI', cap: '"We have been waiting for hours. Please, we just need water for our children."', fn: () => { iy.scene = { stress: 0.9 }; l.scene = { talking: true, stress: 0.9 }; A.piano([57, 60, 64, 62, 60]); } },
      { p: [V(O.x, 1.9, -2.5), V(O.x, 1.9, -4)], l: [V(O.x, 2.2, -12), V(O.x, 2.4, -12)], dur: 3.5, cap: 'There is no more water.', fn: () => { W.setInterior(true); this.inside = true; light(V(0, -50, 0), '#fff', 0); } },
    ], { skippable: 'shot' });
    // Scene 4 — the decision (simulation paused)
    this.lockModal = true;
    const opt = await new Promise(res => this.ui.finalDecision(FINAL.options, res));
    this.lockModal = false;
    s.chooseFinal(opt); A.pour(); A.setMood('tense');
    W.alarmLevel = 0.2;
    // Scene 5 — reactions, shaped by trust built over 72 hours
    const toHosp = opt.id === 'hospital';
    const hospLine = toHosp ? (hospGrade >= 55 ? '"You trusted us. We won\'t waste a single drop. Get the ICU on the line!"' : '"Five litres. After everything... it\'s something. Thank you, Commander."') : (hospGrade >= 55 ? '"I understand, Commander. I just pray you\'re right."' : '"Remember tonight when this ward goes dark."');
    const resLine = !toHosp ? (resGrade >= 55 ? '"Thank you, Commander! The children will drink tonight."' : '"Five litres won\'t erase three days of waiting. But... thank you."') : (s.flags.c1_shelter ? '"You saved us once. I suppose that was our share."' : resGrade >= 55 ? '"We will manage. Somehow. We always do."' : '"Of course. The people always come last."');
    let em;
    const recvShots = toHosp ? [
      { p: [V(-59, 2.2, -55), V(-60, 2, -56.5)], l: [V(-62, 1.2, -60), V(-62, 1.4, -60.5)], dur: 6.5, who: 'DR. ARJUN MENON', cap: hospLine, fn: () => { W.setInterior(false); this.inside = false; light(V(-60.5, 3, -57.5), '#cfe2ff', 14); m.scene = { talking: true, cheer: false, stress: 0 }; p.scene = { cheer: hospGrade >= 55, stress: 0 }; em = W.emitWater(V(-60.8, 2.2, -60), V(0, -0.5, 0), 70, 0.4, 6); } },
      { p: [V(-60.4, 1.5, 49.5), V(-60.8, 1.6, 50.5)], l: [V(-62, 1.2, 45.6), V(-62, 1.2, 45.6)], dur: 6.5, who: 'LAKSHMI DEVI', cap: resLine, fn: () => { m.scene = null; p.scene = null; light(V(-61, 2.8, 48.5), '#ffb070', 10); l.scene = { talking: true, stress: 1 }; a.scene = { stress: 1 }; iy.scene = { stress: 1 }; } },
    ] : [
      { p: [V(-60.4, 1.6, 49.4), V(-61, 1.7, 48.6)], l: [V(-62, 1.2, 45.6), V(-62, 1.4, 45.6)], dur: 6.5, who: 'LAKSHMI DEVI', cap: resLine, fn: () => { W.setInterior(false); this.inside = false; light(V(-61, 2.8, 48.5), '#ffcf98', 14); l.scene = { talking: true, stress: 0 }; a.scene = { cheer: true, stress: 0 }; iy.scene = { stress: 0.2 }; em = W.emitWater(V(-61.25, 2.2, 46.3), V(0, -0.5, 0), 70, 0.4, 6); } },
      { p: [V(-61.2, 1.7, -57), V(-61.4, 1.7, -58)], l: [V(-62, 1.6, -60.5), V(-62, 1.6, -60.5)], dur: 6.5, who: 'DR. ARJUN MENON', cap: hospLine, fn: () => { l.scene = null; a.scene = null; iy.scene = null; light(V(-60.5, 3, -57.5), '#9fb8ff', 10); m.scene = { talking: true, stress: 1 }; p.scene = { stress: 1 }; } },
    ];
    await this.play([...recvShots,
      { p: [V(O.x - 3, 2, 3), V(O.x - 4, 2.2, 5)], l: [V(O.x - 6, 1.4, 7.5), V(O.x - 6, 1.4, 7.5)], dur: 5.5, who: 'AQUA', cap: `Final reserve allocated to the ${toHosp ? 'hospital' : 'residential shelter'}. Recalculating stability... The remaining hours will decide the rest.`, fn: () => { [m, p, l, a, iy].forEach(n => n.scene = null); W.setInterior(true); this.inside = true; light(V(0, -50, 0), '#fff', 0); A.radio(1); } },
    ], { skippable: 'shot' });
    // fast-forward the last hours of the simulation (real system, not scripted)
    W.setInterior(false); this.inside = false; W.alarmLevel = 0.2; this.screenAlert = false;
    const h0 = s.hour; const span = WATER.hoursTotal - h0;
    this.cine = true; document.body.classList.add('cine');
    this.cap(`<b>The final hours pass.</b>`);
    const t0 = performance.now(), D = 9000;
    await new Promise(res => {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / D);
        const target = h0 + span * k; if (target > s.hour) s.tick(target - s.hour);
        const ang = k * 1.4 + 0.6; this.camera.position.set(Math.cos(ang) * 150, 70 - k * 20, Math.sin(ang) * 150); this.camera.lookAt(0, 8, 0);
        this.cap(`<b>The final hours pass.</b> ${s.clock().text}`);
        if (k >= 1 || s.over) return res(); requestAnimationFrame(step);
      };
      step();
    });
    if (!s.over) s.finish();
    document.body.classList.remove('cine'); this.cine = false; this.cap('');
  }

  async endingSequence(ev) {
    this.state = 'ending'; this.pendingEnd = null; store.del(SAVE_KEY);
    this.player.enabled = false; this.player.releaseLock();
    // The First Rain finale: playable rain catch, the city rebuilds, 2052, the message
    try { ev.rain = await this.epilogue(); } catch (err) { console.error(err); document.body.classList.remove('cine'); this.cine = false; }
    this.state = 'ending';
    // Scene 6 — report
    this.camera.position.set(-40, 60, 140); this.camera.lookAt(0, 10, 0);
    await new Promise(res => this.ui.report(ev, res));
    // Scene 7 — ending cinematic
    const paths = {
      F: [V(0, 4, 40), V(-20, 60, 160), V(0, 10, 0), V(0, 20, -40)], A: [V(20, 6, 30), V(60, 50, 140), V(0, 5, -10), V(0, 15, -30)],
      B: [V(-50, 3, -45), V(-30, 40, -10), V(-62, 8, -70), V(-62, 10, -70)], C: [V(-50, 2.5, 52), V(-30, 30, 80), V(-62, 3, 44), V(-62, 6, 40)],
      D: [V(-35, 6, 24), V(24, 9, 24), V(-62, 3, 45), V(60, 4, -60)], E: [V(0, 6.6, -9), V(0, 12, 8), V(0, 8, -60), V(0, 12, -130)],
      G: [V(140, 40, -10), V(120, 22, 30), V(126, 2, -20), V(60, 6, -110)], H: [V(110, 5, -2), V(70, 45, 60), V(106, 0, -16), V(0, 5, 0)], I: [V(0, 3, 30), V(0, 55, 150), V(60, 4, 82), V(0, 15, -30)],
    }[ev.ending];
    const qs = this.endingQuotes(ev);
    this.audio.setMood(ev.ending === 'D' ? 'final' : 'normal'); this.audio.piano(ev.ending === 'D' ? [52, 55, 58, 57] : [60, 64, 67, 72, 71, 67], 1.2);
    this.cine = true; document.body.classList.add('cine'); $('hud').style.opacity = 0;
    if (ev.ending === 'D') this.protesters.forEach(n => n.h.root.visible = true);
    this.ui.ending(ev, qs, () => location.reload());
    const t0 = performance.now();
    const step = () => {
      if (this.state !== 'ending') return;
      const k = Math.min(1, (performance.now() - t0) / 30000); const e = k * k * (3 - 2 * k);
      this.camera.position.copy(paths[0]).lerp(paths[1], e); this.camera.lookAt(paths[2].clone().lerp(paths[3], e));
      requestAnimationFrame(step);
    };
    step();
  }
  endingQuotes(ev) {
    const s = this.sim, q = [];
    const t = s.trust;
    q.push({ who: 'Dr. Menon', text: t.medical >= 60 ? 'The ward survived because someone in that bunker listened.' : t.medical >= 35 ? 'We survived. Not all of our patients did.' : 'I will testify at the inquiry. Every word.' });
    q.push({ who: 'Lakshmi Devi', text: t.residents >= 60 ? 'My children are alive. That is all I will ever need to know.' : t.residents >= 35 ? 'We made it through. I still don\'t know how.' : 'They will write about the water barons. They will write about you.' });
    q.push({ who: t.workers >= t.services ? 'Rajiv Kapoor' : 'Capt. Singh', text: t.workers >= t.services ? (s.sec.industry.prod > 50 ? 'The lights stayed on. The payroll went out. That matters too.' : 'Three thousand jobs. Gone with the water.') : (s.sec.public.stab > 50 ? 'Not one fire went unanswered on my watch. Thank you.' : 'We watched the market burn with empty hoses.') });
    const cx = s.cx;
    if (cx.path || cx.count >= 5) q.push(cx.path === 'expose' && cx.broadcastDone ? { who: 'Sarah Miller, City Live', text: 'Everyone in this city saw the documents. Because one person in that bunker decided we deserved to know.' } : cx.path === 'exploit' ? { who: 'Director Adrian Voss', text: 'Welcome to government, Commander. It is lonelier than it looks.' } : cx.path === 'hide' ? { who: 'Elena Thomas', text: 'You fixed my pumps and buried my report. I still don\'t know which one mattered more.' } : { who: 'Sarah Miller, City Live', text: 'Someone knew where the other water was. I\'m still looking for who.' });
    return q;
  }

  // ------------------------------------------------------------- screens
  drawScreens() {
    const s = this.sim, W = this.world, alert = this.screenAlert, blink = Math.sin(this.t * 6) > 0;
    // live isometric city render → north-wall map + network monitor
    if (!this.netBusy && (this.t - (this.netT || -9)) > 1.5) {
      this.netBusy = true; this.netT = this.t;
      const vals = {}; for (const k of SECTOR_KEYS) vals[k] = s.sec[k].store;
      const img = new Image();
      img.onload = () => {
        if (W.netScreen) { const { ctx: c, canvas: cv, tex } = W.netScreen; c.drawImage(img, 0, 0, cv.width, cv.height); c.fillStyle = 'rgba(6,12,18,.82)'; c.fillRect(0, 0, cv.width, 54); c.fillStyle = '#45c6ff'; c.font = 'bold 30px Oswald, Arial'; c.textAlign = 'left'; c.fillText('CITY WATER NETWORK', 18, 38); c.fillStyle = '#fff'; c.font = 'bold 26px Arial'; c.textAlign = 'right'; c.fillText(`${s.cityWater.toFixed(1)} L left · ${s.clock().text}`, cv.width - 18, 37); c.textAlign = 'left';
          if (!s.started) { c.fillStyle = 'rgba(200,30,30,.88)'; c.fillRect(0, cv.height - 64, cv.width, 64); c.fillStyle = '#fff'; c.font = 'bold 30px Oswald, Arial'; c.textAlign = 'center'; c.fillText('AQUA: ALL VALVES CLOSED · PRESS E TO ALLOCATE', cv.width / 2, cv.height - 22); c.textAlign = 'left'; }
          tex.needsUpdate = true; }
        if (W.wallMap) { const { ctx: c, canvas: cv, tex } = W.wallMap; const w = cv.width, h = cv.height;
          c.drawImage(img, 0, 95, 1000, 1000 * h / w, 0, 0, w, h);
          c.fillStyle = 'rgba(8,16,24,.86)'; c.beginPath(); c.moveTo(w / 2 - 430, 0); c.lineTo(w / 2 + 430, 0); c.lineTo(w / 2 + 390, 84); c.lineTo(w / 2 - 390, 84); c.fill();
          c.fillStyle = '#fff'; c.font = 'bold 52px Oswald, Arial'; c.textAlign = 'center'; c.fillText('THE LAST 100 LITRES — WATER COMMAND', w / 2, 60);
          c.fillStyle = 'rgba(8,16,24,.8)'; c.fillRect(18, 18, 360, 120); c.fillRect(w - 378, 18, 360, 120);
          c.textAlign = 'left'; c.fillStyle = '#9fd8ff'; c.font = 'bold 26px Oswald, Arial'; c.fillText('EMERGENCY WATER RESERVE', 36, 56); c.fillStyle = '#fff'; c.font = 'bold 60px Oswald, Arial'; c.fillText(`${s.cityWater.toFixed(1)} L`, 36, 120);
          let alloc = 0; for (const k of SECTOR_KEYS) alloc += s.sec[k].store; const avail = Math.max(0.01, s.available);
          c.textAlign = 'right'; c.fillStyle = '#9fd8ff'; c.font = 'bold 26px Oswald, Arial'; c.fillText('DISTRICT ALLOCATION', w - 36, 56); c.fillStyle = '#fff'; c.font = 'bold 60px Oswald, Arial'; c.fillText(`${Math.round(alloc / avail * 100)}%`, w - 36, 120);
          c.textAlign = 'center'; c.fillStyle = '#ffb547'; c.font = 'bold 30px Oswald, Arial'; c.fillText(`${s.clock().text}${s.started ? ' · ' + Math.ceil(s.hoursLeft) + 'H LEFT' : ' · AWAITING ALLOCATION'}`, w / 2, 122);
          if (this.cxBroadcastFx) { c.fillStyle = 'rgba(10,10,10,.82)'; c.fillRect(0, 0, w, h); c.fillStyle = blink ? '#ff2a1a' : '#a01010'; c.fillRect(0, 150, w, 90); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'bold 64px Oswald, Arial'; c.fillText('EMERGENCY BROADCAST · CITY-WIDE', w / 2, 215); c.font = 'bold 84px Oswald, Arial'; c.fillText('THE TRUTH ABOUT SITE R-7', w / 2, 380); c.font = '36px Arial'; c.fillStyle = '#ffd'; c.fillText(`${s.cx.count} pieces of evidence released · ${Math.round(s.cx.res.raw + s.cx.res.purified)} litres found beneath the city`, w / 2, 460); }
          if (alert) { c.fillStyle = 'rgba(160,10,10,.55)'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 110px Oswald, Arial'; c.fillText(`${s.sealed} LITRES REMAINING`, w / 2, h / 2 + 40); }
          c.textAlign = 'left'; tex.needsUpdate = true; }
        this.netBusy = false; };
      img.onerror = () => { this.netBusy = false; };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(citySceneSVG(s, vals, { anim: false }));
    }
    // right wall display: time + current alerts
    if (W.alertScreen) { const { ctx: c, canvas: cv, tex } = W.alertScreen; const w = cv.width, h = cv.height;
      c.fillStyle = '#04090f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff4b4b'; c.fillRect(0, 0, w, 8);
      c.textAlign = 'left'; c.fillStyle = '#ffb547'; c.font = 'bold 44px Oswald, Arial'; c.fillText(s.clock().text, 30, 70);
      c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = 'bold 30px Oswald, Arial'; c.fillText(!s.started ? 'CLOCK STARTS ON ALLOCATION' : this.speed === 0 ? 'PAUSED' : `SPEED ${this.speed}×`, w - 30, 66);
      c.textAlign = 'left'; c.fillStyle = '#8fd8ff'; c.font = 'bold 28px Oswald, Arial'; c.fillText('CURRENT ALERTS', 30, 130);
      const ws = aquaWarnings(s).filter(x => x.sev !== 'info').slice(0, 5);
      c.font = '24px Arial';
      if (!ws.length) { c.fillStyle = '#5fe08a'; c.fillText('All sectors within tolerance.', 30, 175); }
      ws.forEach((x, i) => { c.fillStyle = x.sev === 'crit' ? (blink || i ? '#ff6a5a' : '#a03030') : '#ffb547'; c.fillRect(30, 152 + i * 66, 8, 48); c.fillStyle = '#fff'; c.font = 'bold 24px Oswald, Arial'; c.fillText(x.title, 52, 172 + i * 66); c.fillStyle = '#bcd'; c.font = '20px Arial'; c.fillText(x.text.slice(0, 70), 52, 198 + i * 66); });
      tex.needsUpdate = true; }
    // workstation screens
    if (W.stationScreens) {
      const draw = (id, title, color, lines) => { const st = W.stationScreens[id]; if (!st) return; const { ctx: c, canvas: cv, tex } = st; c.fillStyle = '#06111a'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = color; c.fillRect(0, 0, cv.width, 8); c.textAlign = 'left'; c.font = 'bold 34px Oswald, Arial'; c.fillText(title, 22, 56); lines.forEach(([t, col, f], i) => { c.fillStyle = col || '#cde'; c.font = f || '24px Arial'; c.fillText(t, 22, 104 + i * 40); }); c.fillStyle = '#7f95a6'; c.font = '20px Arial'; c.fillText('PRESS E TO OPERATE', 22, cv.height - 18); tex.needsUpdate = true; };
      const I = this.intel;
      draw('aqua', 'AQUA INTELLIGENCE', '#00c7fd', [[I.connected ? `OpenVINO on ${I.status.device}` : 'Server offline · rule-based', I.connected ? '#5fe08a' : '#ffb547'], [`City stability ${Math.round(s.cityStability)}%`], [`${aquaWarnings(s).filter(x => x.sev === 'crit').length} critical warnings`, '#ff8a80']]);
      draw('intel', 'CLASSIFIED INVESTIGATION', '#ff6a5a', this.investigationScreenLines ? this.investigationScreenLines() : [['ACCESS RESTRICTED', '#ff8a80', 'bold 28px Oswald, Arial']]);
      draw('comms', 'COMMUNICATIONS', '#5fe08a', [[`${s.history.length} log entries`], [s.history.length ? s.history[s.history.length - 1].text.replace(/<[^>]+>/g, '').slice(0, 34) : 'No traffic yet', '#9ab']]);
      draw('time', 'TIME CONTROL', '#ffb547', [[s.clock().text, '#fff', 'bold 40px Oswald, Arial'], [!s.started ? 'Starts on allocation' : this.speed === 0 ? 'PAUSED' : `Running at ${this.speed}×`, this.speed === 0 ? '#ff8a80' : '#5fe08a']]);
      draw('ops', 'EMERGENCY OPERATIONS', '#ff4b4b', [[`${s.active.length} active incident${s.active.length === 1 ? '' : 's'}`, s.active.length ? (blink ? '#ff6a5a' : '#a03030') : '#5fe08a', 'bold 30px Oswald, Arial'], [s.active.length ? EVENTS[s.active[0].id].title : 'No active emergencies', '#cde']]);
    }
    // main screen
    { const { ctx: c, canvas: cv, tex } = W.mainScreen; const w = cv.width, h = cv.height;
      c.fillStyle = '#04090f'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#0e2a3a'; for (let i = 0; i < w; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); } for (let i = 0; i < h; i += 32) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
      if (alert) {
        c.fillStyle = blink ? '#ff2a1a' : '#5a0a08'; c.font = 'bold 54px Oswald, Arial'; c.textAlign = 'center';
        c.fillText('HOSPITAL: CRITICAL WATER SHORTAGE', w / 2, 120); c.fillText('RESIDENTIAL SHELTER: CRITICAL WATER SHORTAGE', w / 2, 200);
        c.fillStyle = '#fff'; c.font = 'bold 130px Oswald, Arial'; c.fillText(`${s.sealed} LITRES REMAINING`, w / 2, 380);
      } else {
        c.textAlign = 'left'; c.fillStyle = '#8fd8ff'; c.font = 'bold 30px Oswald, Arial'; c.fillText('EMERGENCY WATER RESERVE', 34, 54);
        c.fillStyle = '#fff'; c.font = 'bold 96px Oswald, Arial'; c.fillText(`${s.cityWater.toFixed(1)} L`, 30, 150);
        c.font = '22px Arial'; c.fillStyle = '#9ab'; c.fillText(`of 100 LITRES · unallocated ${s.reserve.toFixed(1)} L · sealed ${s.sealed} L`, 34, 186);
        c.textAlign = 'right'; c.fillStyle = '#ffb547'; c.font = 'bold 36px Oswald, Arial'; c.fillText(s.clock().text, w - 30, 60);
        c.fillStyle = '#fff'; c.font = 'bold 26px Oswald, Arial'; c.fillText(s.started ? `${Math.ceil(s.hoursLeft)} HOURS REMAINING` : 'AWAITING ALLOCATION', w - 30, 100);
        c.fillText(`CITY STABILITY ${Math.round(s.cityStability)}%`, w - 30, 140);
        SECTOR_KEYS.forEach((k, i) => {
          const x = 30 + i * 248, y = 230, st = s.sec[k].stab; const cl = st >= 60 ? '#5fe08a' : st >= 35 ? '#ffb547' : '#ff4b4b';
          c.fillStyle = 'rgba(20,40,60,.7)'; c.fillRect(x, y, 230, 250); c.fillStyle = SECTORS[k].color; c.fillRect(x, y, 230, 6);
          c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = 'bold 26px Oswald, Arial'; c.fillText(SECTORS[k].name.toUpperCase(), x + 14, y + 44);
          c.font = 'bold 54px Oswald, Arial'; c.fillStyle = cl; c.fillText(Math.round(st) + '%', x + 14, y + 108);
          c.font = '18px Arial'; c.fillStyle = '#bcd'; c.fillText(`Allocated ${s.sec[k].store.toFixed(1)} L`, x + 14, y + 140); c.fillText(`Supply ${Math.round(s.sec[k].ratio * 100)}% · Infra ${Math.round(s.sec[k].infra)}%`, x + 14, y + 166); c.fillText(`${SECTORS[k].population.toLocaleString()} affected`, x + 14, y + 192);
          const hst = this.history[k].slice(-30); c.strokeStyle = cl; c.lineWidth = 2; c.beginPath(); hst.forEach((v, j) => { const px = x + 14 + j * 7, py = y + 238 - v * 0.35; j ? c.lineTo(px, py) : c.moveTo(px, py); }); c.stroke();
        });
        if (s.active.length) { c.fillStyle = blink ? '#ff4b4b' : '#a02020'; c.font = 'bold 22px Oswald, Arial'; c.textAlign = 'left'; c.fillText('ACTIVE: ' + s.active.map(a => EVENTS[a.id].title.toUpperCase()).join(' · '), 34, 210); }
      }
      tex.needsUpdate = true; }
    // sector screens
    SECTOR_KEYS.forEach((k, i) => {
      const { ctx: c, canvas: cv, tex } = W.sectorScreens[i]; const w = cv.width, h = cv.height; const x = s.sec[k];
      c.fillStyle = '#050b12'; c.fillRect(0, 0, w, h); c.fillStyle = SECTORS[k].color; c.fillRect(0, 0, w, 8);
      c.fillStyle = '#fff'; c.font = 'bold 34px Oswald, Arial'; c.textAlign = 'left'; c.fillText(SECTORS[k].district.toUpperCase(), 20, 52);
      const st = statusOf(x.stab); c.fillStyle = st === 'stable' ? '#5fe08a' : st === 'warning' ? '#ffb547' : (blink ? '#ff4b4b' : '#902020'); c.font = 'bold 26px Oswald, Arial'; c.fillText(st.toUpperCase(), 20, 90);
      c.font = '20px Arial'; c.fillStyle = '#bcd';
      [['Stability', Math.round(x.stab) + '%'], ['Store', x.store.toFixed(1) + ' L'], ['Supply', Math.round(x.ratio * 100) + '%'], ['Infrastructure', Math.round(x.infra) + '%'], ['Trust', Math.round(s.trust[SECTORS[k].trust])]].forEach(([a, b], j) => { c.fillText(a, 20, 130 + j * 32); c.textAlign = 'right'; c.fillText(String(b), w - 20, 130 + j * 32); c.textAlign = 'left'; });
      tex.needsUpdate = true;
    });
    // terminal
    { const { ctx: c, canvas: cv, tex } = W.termScreen; c.fillStyle = '#04121c'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#45c6ff'; c.font = 'bold 30px Oswald, Arial'; c.textAlign = 'center'; c.fillText('WATER ALLOCATION CONSOLE', 256, 70); c.fillStyle = blink && !s.started ? '#fff' : '#9ab'; c.font = 'bold 24px Arial'; c.fillText(s.started ? 'REDISTRIBUTION AVAILABLE' : 'AWAITING INITIAL ALLOCATION', 256, 130); c.fillStyle = '#ffb547'; c.fillText(`${s.available.toFixed(1)} L AVAILABLE`, 256, 180); tex.needsUpdate = true; }
    // map table
    { const c = W.mapCanvas.getContext('2d'); c.clearRect(0, 0, 512, 512); c.fillStyle = 'rgba(4,20,30,.9)'; c.beginPath(); c.arc(256, 256, 256, 0, 7); c.fill();
      c.strokeStyle = 'rgba(64,192,255,.25)'; for (let i = 0; i < 512; i += 24) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(512, i); c.stroke(); }
      const P = { hospital: [[70, 90], [240, 70], [245, 240], [90, 250]], industry: [[272, 70], [440, 95], [430, 245], [268, 240]], residential: [[90, 272], [245, 275], [240, 440], [80, 420]], public: [[268, 275], [430, 268], [440, 420], [270, 445]] };
      for (const k of SECTOR_KEYS) { const st = statusOf(s.sec[k].stab); c.fillStyle = st === 'stable' ? 'rgba(60,220,120,.55)' : st === 'warning' ? 'rgba(255,180,60,.55)' : `rgba(255,60,50,${blink ? .75 : .45})`; c.beginPath(); P[k].forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); c.strokeStyle = '#bff'; c.lineWidth = 2; c.stroke(); }
      c.fillStyle = '#fff'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.fillText('HOSP', 160, 165); c.fillText('IND', 350, 165); c.fillText('RES', 160, 360); c.fillText('PUB', 350, 360);
      W.mapTex.needsUpdate = true;
      for (const k of SECTOR_KEYS) { const col = W.holoCols[k]; const st = s.sec[k].stab; col.material.color.set(st >= 60 ? '#40ff80' : st >= 35 ? '#ffb030' : '#ff3020'); col.scale.y = 0.3 + st / 50; col.position.y = 1.05 + col.scale.y / 2; }
    }
  }

  // ------------------------------------------------------------- menus
  showTitle() {
    this.state = 'menu';
    const hasSave = !!store.get(SAVE_KEY);
    $('menu').classList.remove('hidden');
    $('menuIn').innerHTML = `<h1>LAST <em>100</em><br>LITRES</h1><div class="tag">2042. The city's water is gone. You have 100 litres, 72 hours and four districts that all need more than you can give.</div>
      <button class="btn primary" id="mNew">New game</button>${hasSave ? '<button class="btn" id="mCont">Continue</button>' : ''}<button class="btn" id="mHow">How to play</button><button class="btn" id="mSet">Settings</button><button class="btn" id="mDev">Developers</button>
      <div class="small">Best with mouse and keyboard, sound on. Every litre matters. Every decision has consequences. You cannot save everyone.</div><div class="small" id="intelNote">${this.intelNote()}</div>`;
    $('mNew').onclick = () => this.newGame();
    if (hasSave) $('mCont').onclick = () => this.continueGame();
    $('mHow').onclick = () => this.howTo();
    $('mSet').onclick = () => this.settingsMenu();
    $('mDev').onclick = () => this.developers();
  }
  developers(back) {
    const names = ['Satvik P', 'Sanjay S', 'Rajath Kiran Gowda', 'Nandu Krishna Ks'];
    const menu = $('menu'), wasMenu = !menu.classList.contains('hidden'); menu.classList.add('hidden');
    this.ui.open(`${this.ui.head('DEVELOPERS', 'LAST 100 LITRES')}<div style="display:flex;flex-direction:column;gap:10px;max-width:420px;margin:6px 0 4px">${names.map(n => `<div style="font:600 22px Oswald,sans-serif;letter-spacing:.04em;padding:10px 14px;border-left:3px solid var(--acc);background:rgba(69,198,255,.07)">${n}</div>`).join('')}</div>`, '', () => { if (wasMenu) menu.classList.remove('hidden'); back && back(); });
  }
  howTo(back) {
    this.ui.open(`${this.ui.head('HOW TO PLAY')}<div class="howto">
      <div><h3>Move & interact</h3><kbd>W A S D</kbd> walk · <kbd>Shift</kbd> run · <kbd>Space</kbd> jump · mouse to look (click the view to capture the mouse; arrow keys also turn). <kbd>E</kbd> interacts with anything that shows a prompt.</div>
      <div><h3>Allocate the water</h3>Enter the Command Centre bunker on the central plaza. At the Distribution Terminal, split 95 litres across the four sectors. 5 litres are sealed for the final emergency. The 72-hour clock starts when you confirm.</div>
      <div><h3>Keep the city alive</h3>Sectors ration their water over the remaining hours. Low supply lowers stability, damages infrastructure and erodes trust. Return to the terminal to redistribute unconsumed water.</div>
      <div><h3>Go out into the city</h3>Talk to people. Promises and decisions change their trust. High trust unlocks tips that save water; low trust means hostility and protests. Repair leaks and broken tankers on site.</div>
      <div><h3>Command tools</h3><kbd>M</kbd> live city map · AQUA the AI advisor and the decision log are in the Command Centre · <kbd>1</kbd>–<kbd>5</kbd> simulation speed (1×, 2×, 4×, 8×, 16×) · <kbd>P</kbd> pause time.</div>
      <div><h3>The final 5 litres</h3>Moral dilemmas arrive by emergency radio. Near the end, the sealed reserve becomes the hardest decision of all. There is no perfect strategy and six possible endings.</div></div>`, '', back);
  }
  settingsMenu(back) {
    const st = this.settings;
    const w = this.ui.open(`${this.ui.head('SETTINGS')}<div class="settings">
      <label>Graphics quality<select id="sQ"><option value="low">Low — fastest, no shadows or bloom</option><option value="medium">Medium — shadows + bloom</option><option value="high">High — full resolution, sharp shadows</option></select></label>
      <label>Mouse sensitivity<input type="range" id="sS" min="0.3" max="2.5" step="0.1" value="${st.sens}"></label>
      <label>Volume<input type="range" id="sV" min="0" max="1" step="0.05" value="${st.vol}"></label>
      <label>Show FPS<select id="sF"><option value="0">Off</option><option value="1">On</option></select></label>
      <p style="font-size:12.5px;color:var(--mute)">Changing graphics quality reloads the page. Your progress is auto-saved.</p></div>`, '', back);
    $('sQ').value = st.quality; $('sF').value = st.fps ? '1' : '0';
    const saveS = () => store.set(SET_KEY, JSON.stringify(st));
    $('sQ').onchange = e => { st.quality = e.target.value; saveS(); this.save(); location.reload(); };
    $('sS').oninput = e => { st.sens = +e.target.value; this.player.sens = st.sens; saveS(); };
    $('sV').oninput = e => { st.vol = +e.target.value; this.audio.setVolume(st.vol); saveS(); };
    $('sF').onchange = e => { st.fps = e.target.value === '1'; saveS(); };
  }
  pauseMenu() {
    this.player.enabled = false; this.player.releaseLock();
    const w = this.ui.open(`${this.ui.head('PAUSED', this.sim.clock().text)}<div style="max-width:360px">
      <button class="btn" id="pRes">Resume</button><button class="btn" id="pHow">How to play</button><button class="btn" id="pSet">Settings</button><button class="btn" id="pSave">Save game</button><button class="btn" id="pQuit">Quit to title</button></div>`, '', () => this.afterModal());
    $('pRes').onclick = () => this.ui.close();
    $('pHow').onclick = () => { this.ui.onClose = null; this.howTo(() => this.pauseMenu()); };
    $('pSet').onclick = () => { this.ui.onClose = null; this.settingsMenu(() => this.pauseMenu()); };
    $('pSave').onclick = () => { this.save(); this.ui.alert('Game Saved', 'Progress stored in this browser.', 'ok', 3000); };
    $('pQuit').onclick = () => { this.save(); location.reload(); };
  }

  async newGame() {
    this.audio.init(); store.del(SAVE_KEY);
    $('menu').classList.add('hidden'); this.state = 'cine';
    await this.opening();
    this.startPlay();
    this.ui.objective('Enter the Emergency Water Command Centre bunker, straight ahead on the plaza.');
    setTimeout(() => this.ui.alert('THE LAST 100 LITRES', 'The tanker has arrived. Go underground to the Command Centre and allocate the water.', 'info', 9000), 600);
  }
  continueGame() {
    this.audio.init();
    try { const d = JSON.parse(store.get(SAVE_KEY)); this.sim.load(d.sim); this.player.teleport(V(...d.pos), d.yaw); this.firstAllocDone = this.sim.started; this.history = d.history || this.history; if (d.inside) { this.inside = true; this.world.setInterior(true, d.zone || 'hq'); } this.cxSync(); }
    catch (e) { console.warn(e); }
    $('menu').classList.add('hidden'); this.startPlay();
  }
  startPlay() {
    this.state = 'play'; this.endCine();
    $('hud').classList.remove('hidden'); $('hud').style.opacity = 1;
    if (!this.player.pos.lengthSq()) this.player.teleport(V(0, 0, 16), 0);
    else if (!this.inside && this.player.pos.z === 18) this.player.teleport(V(0, 0, 14), 0);
    this.player.enabled = true; this.player.requestLock();
    this.ui.hint(this.player.lockFailed ? 'Drag with the mouse to look around' : 'Click to look around');
  }
  save() {
    if (this.state !== 'play' && this.state !== 'cine') return;
    if (!this.sim.started) return;
    store.set(SAVE_KEY, JSON.stringify({ sim: this.sim.serialize(), pos: [this.player.pos.x, 0, this.player.pos.z], yaw: this.player.yaw, inside: this.inside, zone: this.world.inFacility ? 'facility' : 'hq', history: this.history }));
  }

  objectiveText() {
    const s = this.sim;
    if (!s.started) return this.inside ? 'Open the City Control Panel (terminal under the big screen, or the network monitor on the right) and tap the buildings to allocate water.' : 'Enter the Emergency Water Command Centre bunker on the central plaza.';
    const res = s.active.find(a => EVENTS[a.id].resolve);
    if (res) { const ev = EVENTS[res.id]; return `URGENT: ${ev.resolve.label} — ${ev.sector ? SECTORS[ev.sector].district : 'Central Plaza'}${res.id === 'protest' ? ' (Central Plaza)' : ''}. Before hour ${res.until}.`; }
    const pr = s.promises[0]; if (pr) return `Keep your promise: send more water to ${SECTORS[pr.sector].name} before hour ${pr.deadline} (Distribution Terminal).`;
    const worst = SECTOR_KEYS.reduce((a, k) => s.sec[k].stab < s.sec[a].stab ? k : a, 'hospital');
    if (s.sec[worst].stab < 35) return `${SECTORS[worst].district} is critical. Visit it, or rebalance water at the Command Centre.`;
    return `Keep the city alive for ${Math.ceil(s.hoursLeft)} more hours. Visit the districts, talk to people, rebalance water at the Command Centre.`;
  }

  // ---------------------------------------------------------------- loop
  loop() {
    const dt = Math.min(0.05, this.clock.getDelta()); this.t += dt;
    const s = this.sim;
    if (this.state === 'menu') { const a = this.t * 0.04; this.camera.position.set(Math.cos(a) * 120, 45, Math.sin(a) * 120); this.camera.lookAt(0, 8, 0); }
    if (this.state === 'play') {
      if (!this.cine) {
        this.player.update(dt);
        const busy = this.ui.modalOpen || this.ui.dlgOpen;
        if (!busy && s.started && !s.over) s.tick(dt / WATER.realSecondsPerHour * this.speed);
        if (this.pendingDilemma && !busy) { const d = this.pendingDilemma; this.pendingDilemma = null; this.showDilemma(d); }
        if (this.pendingFinal && !busy) { this.pendingFinal = false; this.finalSequence().then(() => { if (this.pendingEnd) this.endingSequence(this.pendingEnd); }); }
        else if (this.pendingEnd && !busy && this.state === 'play') this.endingSequence(this.pendingEnd);
        // HUD
        const pp = this.player.pos;
        const district = this.world.inFacility ? (pp.z < F_ORIGIN_Z - 22 ? 'Site R-7 · Hidden Reservoir' : 'Maintenance Tunnel M-7 · Underground') : this.inside ? 'Command Centre · Underground' : (Math.abs(pp.x) < 22 && Math.abs(pp.z) < 22) ? 'Central Plaza' : SECTORS[pp.x < 0 ? (pp.z < 0 ? 'hospital' : 'residential') : (pp.z < 0 ? 'industry' : 'public')].district;
        this.ui.hud({ speed: this.speed, district, held: this.ui.modalOpen || this.ui.dlgOpen });
        const marks = [];
        if (!this.inside) {
          const mk = (p, label, color) => marks.push({ ang: Math.atan2(-(p.x - pp.x), -(p.z - pp.z)), label, color });
          mk(this.world.points.hqDoor, 'HQ', '#45c6ff');
          for (const k of SECTOR_KEYS) { const st = s.sec[k].stab; mk(this.world.points[k], { hospital: 'HOSP', residential: 'RES', industry: 'IND', public: 'PUB' }[k], st >= 60 ? '#5fe08a' : st >= 35 ? '#ffb547' : '#ff4b4b'); }
          if (s.isActive('pipeline_leak')) mk(this.world.points.leak, '! LEAK', '#ff4b4b');
          if (s.isActive('tanker_breakdown')) mk(this.world.points.tanker, '! TANKER', '#ff4b4b');
          if (s.isActive('protest')) mk(this.world.points.protest, '! PROTEST', '#ff4b4b');
          this.cxMarks(mk);
        }
        this.ui.compass(this.player.yaw, marks);
        if (!busy) { const it = this.currentInteractable(); this.ui.prompt(it ? it.label : null); } else this.ui.prompt(null);
        this.objT = (this.objT || 0) - dt; if (this.objT < 0) { this.objT = 0.5; this.ui.objective(this.objectiveText()); this.cxHud(); }
        // ambient barks from crowds
        this.barkT = (this.barkT || 4) - dt;
        if (this.barkT < 0 && !busy && !this.inside) {
          this.barkT = 7;
          const near = this.npcs.find(n => n.kind !== 'named' && n.kind !== 'operator' && n.h.root.visible && n.h.root.position.distanceTo(pp) < 4.5);
          if (near) { const b = bandOf(s.sec[near.sector || 'residential'].stab); const L = { high: ['Things are a little better today.', 'The tanker came on time!', 'Maybe we will make it.'], mid: ['Two cups a day. We manage.', 'Have you heard when the next delivery is?', 'My neighbour shares with us.'], low: ['Where is the water, Commander?', 'My children haven\'t washed in days.', 'They say the hospital gets everything.'], critical: ['Water! Please!', 'We are dying here!', 'You promised us!'] }[b]; this.ui.bark('Resident', L[Math.floor(Math.random() * L.length)]); }
        }
      }
    }
    // world state visuals
    const c = s.clock();
    this.world.setTime(c.tod, this.cine || this.state !== 'play' ? this.camera.position : this.player.pos, this.inside);
    this.world.smokeRate = Math.max(0, s.sec.industry.prod / 100);
    this.world.update(this.t, dt, this.cine || this.state !== 'play' ? this.camera.position : this.player.pos);
    this.updateNPCs(dt);
    if (this.epi) this.epiFrame(dt);
    if (this.state === 'play') this.cxUpdate(dt);
    this.intT = (this.intT || 0) - dt; if (this.intT < 0) { this.intT = 0.5; this.drawIntel(); }
    if (this.state === 'play' && !s.started && !this.cine && !this.ui.modalOpen) { this.preWarnT = (this.preWarnT ?? 8) - dt; if (this.preWarnT < 0) { this.preWarnT = 30; this.aquaWarn(1, true); } }
    this.scrT = (this.scrT || 0) - dt; if (this.scrT < 0 && (this.inside || this.state === 'final')) { this.scrT = 0.25; this.drawScreens(); }
    // audio
    const tension = s.started ? Math.min(1, s.hour / 72 * 0.6 + (100 - s.cityStability) / 150) : 0.1;
    this.audio.update(dt, { pos: this.cine || this.state !== 'play' ? this.camera.position : this.player.pos, inside: this.inside, night: this.world.night, factoryOn: this.world.smokeRate, leakNear: Math.max(s.isActive('pipeline_leak') ? Math.max(0, 1 - this.player.pos.distanceTo(this.world.points.leak) / 25) : 0, this.state === 'play' ? this.cxFlowNear() : 0), tension, cinematic: !!this.cine, protest: s.isActive('protest') });
    if (this.vig) { this.vig.uniforms.time.value = this.t; this.vig.uniforms.red.value = this.state === 'final' ? 0.35 + Math.sin(this.t * 3) * 0.1 : (s.started ? Math.max(0, (35 - s.cityStability) / 60) : 0); }
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    // fps
    this.frames++; this.fpsT += dt; if (this.fpsT > 0.5) { $('fps').textContent = this.settings.fps ? Math.round(this.frames / this.fpsT) + ' fps' : ''; this.fps = this.frames / this.fpsT; this.frames = 0; this.fpsT = 0; }
  }
}

installCxUI(UI); installCx(Game); installEpilogue(Game);
const F_ORIGIN_Z = 0;
window.addEventListener('DOMContentLoaded', () => {
  try { window.game = new Game(); }
  catch (e) { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = 'Could not start WebGL: ' + e.message; }
});
