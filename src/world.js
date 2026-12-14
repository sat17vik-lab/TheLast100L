// ============================================================================
// World builder: drought-stricken city with four districts, central command
// centre entrance, emergency tanker and the underground operations room.
// Static geometry is batched per material to keep draw calls low.
// ============================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildConspiracySurface, buildFacility } from './cxworld.js';
import * as TX from './textures.js';
import { mat } from './npc.js';

export const INTERIOR_ORIGIN = new THREE.Vector3(1000, 0, 0);

class Batcher {
  constructor() { this.groups = new Map(); }
  add(geo, material, pos, rot = null, scale = null, opts = {}) {
    const g = geo.index ? geo.clone() : geo.clone();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    if (rot) q.setFromEuler(rot instanceof THREE.Euler ? rot : new THREE.Euler(rot[0], rot[1], rot[2]));
    m.compose(new THREE.Vector3(...(Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z])), q, scale ? new THREE.Vector3(...scale) : new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    const key = material.uuid + (opts.noShadow ? 'n' : '');
    if (!this.groups.has(key)) this.groups.set(key, { material, geos: [], noShadow: opts.noShadow });
    this.groups.get(key).geos.push(g.index ? g.toNonIndexed() : g);
  }
  build(parent) {
    for (const { material, geos, noShadow } of this.groups.values()) {
      // ensure consistent attributes
      for (const g of geos) { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); }
      const merged = mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = !noShadow; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh);
    }
    this.groups.clear();
  }
}

// Box with world-scaled UVs so facade textures tile per 12m
function facadeBox(w, h, d, unit = 12) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      if (f === 2 || f === 3) { uv.setXY(idx, 0.5, 0.985); continue; }
      uv.setXY(idx, uv.getX(idx) * dims[f][0] / unit, uv.getY(idx) * dims[f][1] / unit);
    }
  }
  return g;
}

export class World {
  constructor(scene, quality) {
    this.scene = scene; this.quality = quality;
    this.colliders = [];       // {minX,maxX,minZ,maxZ, interior?}
    this.interactables = [];
    this.anim = [];            // per-frame animated things
    this.nightMats = [];       // materials whose emissive scales at night
    this.points = {};          // named locations
    this.batch = new Batcher();
    this.root = new THREE.Group(); scene.add(this.root);
    this.buildMaterials();
    this.buildSkyAndLights();
    this.buildGround();
    this.buildRoads();
    this.buildPlaza();
    this.buildHospital();
    this.buildResidential();
    this.buildIndustrial();
    this.buildPublic();
    this.buildStreetLife();
    this.buildSkyline();
    buildConspiracySurface(this);
    this.batch.build(this.root);
    this.buildInterior();
    buildFacility(this);
    this.buildParticles();
  }

  // ------------------------------------------------------------ materials
  buildMaterials() {
    const F = (o, rough = 0.85) => { const f = TX.facade(o); const m = new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissiveMap, emissive: '#ffffff', emissiveIntensity: 0, roughness: rough, metalness: o.style === 'glass' ? 0.4 : 0 }); this.nightMats.push({ m, max: o.style === 'glass' ? 0.45 : 0.9 }); return m; };
    this.M = {
      aptA: F({ base: '#cdb38f', seed: 2 }), aptB: F({ base: '#c79a86', seed: 3 }), aptC: F({ base: '#b9b2a2', seed: 4 }),
      aptD: F({ base: '#d6c7a4', seed: 9, frame: '#6a5a4a' }),
      glass: F({ base: '#c8d2d8', glass: '#4f7d9c', frame: '#d8dde0', style: 'glass', seed: 5, warm: false, litChance: 0.6 }, 0.3),
      office: F({ base: '#9ea3a8', glass: '#33495a', frame: '#c0c4c8', style: 'glass', seed: 6, litChance: 0.4 }, 0.5),
      indus: F({ base: '#8a8f93', glass: '#2a3238', frame: '#6a6e72', style: 'industrial', seed: 7, litChance: 0.2 }, 0.7),
      muni: F({ base: '#e2d6bc', glass: '#3a3a3a', frame: '#bcae92', seed: 8, litChance: 0.3 }),
      fireB: F({ base: '#a8392b', glass: '#2a2a2a', frame: '#e8e0d0', seed: 10, litChance: 0.3 }),
      skyline: new THREE.MeshLambertMaterial({ map: TX.facade({ base: '#9a8f86', seed: 12, litChance: 0.25 }).map, emissive: '#000' }),
      concrete: new THREE.MeshStandardMaterial({ map: TX.concrete(3), color: '#bdb6aa', roughness: 0.95 }),
      darkConcrete: new THREE.MeshStandardMaterial({ map: TX.concrete(4), color: '#77726b', roughness: 0.95 }),
      metal: new THREE.MeshStandardMaterial({ color: '#8b8f94', roughness: 0.45, metalness: 0.8 }),
      rust: new THREE.MeshStandardMaterial({ color: '#7a4a32', roughness: 0.8, metalness: 0.5 }),
      pipe: new THREE.MeshStandardMaterial({ color: '#9a6a3a', roughness: 0.55, metalness: 0.7 }),
      white: new THREE.MeshStandardMaterial({ color: '#efece6', roughness: 0.7 }),
      tent: new THREE.MeshStandardMaterial({ color: '#e8e4da', roughness: 0.9, side: THREE.DoubleSide }),
      red: new THREE.MeshStandardMaterial({ color: '#c4261d', roughness: 0.5, metalness: 0.2 }),
      blue: new THREE.MeshStandardMaterial({ color: '#2a68b8', roughness: 0.45, metalness: 0.3 }),
      yellow: new THREE.MeshStandardMaterial({ color: '#e8b92a', roughness: 0.5 }),
      black: new THREE.MeshStandardMaterial({ color: '#1e1e1e', roughness: 0.6 }),
      tire: new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.9 }),
      glassV: new THREE.MeshStandardMaterial({ color: '#1c2a33', roughness: 0.1, metalness: 0.9 }),
      wood: new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.95 }),
      deadwood: new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 1 }),
      dryGrass: new THREE.MeshStandardMaterial({ color: '#8a7a4a', roughness: 1 }),
      barrier: new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.9 }),
      stripeRed: new THREE.MeshStandardMaterial({ color: '#d0281c', roughness: 0.6 }),
      water: new THREE.MeshStandardMaterial({ color: '#3aa0ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85, emissive: '#0a3a6a', emissiveIntensity: 0.4 }),
      lamp: new THREE.MeshStandardMaterial({ color: '#fff2c8', emissive: '#ffcf7a', emissiveIntensity: 0 }),
      curb: new THREE.MeshStandardMaterial({ color: '#9a948a', roughness: 0.9 }),
      sidewalk: new THREE.MeshStandardMaterial({ map: TX.concrete(6, '#a39a8c'), roughness: 0.95 }),
    };
    this.M.sidewalk.map.repeat.set(1, 1);
    this.nightMats.push({ m: this.M.lamp, max: 3 });
  }

  sign(text, w, h, pos, rotY = 0, o = {}) {
    const t = TX.textTexture(text, { w: o.pw || 512, h: o.ph || Math.round(512 * h / w), ...o });
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: o.glow ?? 0.35, roughness: 0.6 });
    if (o.glow) this.nightMats.push({ m, max: o.glow * 2.5, min: o.glow });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(...pos); mesh.rotation.y = rotY; this.root.add(mesh);
    return mesh;
  }
  collider(cx, cz, w, d, pad = 0) { this.colliders.push({ minX: cx - w / 2 - pad, maxX: cx + w / 2 + pad, minZ: cz - d / 2 - pad, maxZ: cz + d / 2 + pad }); }
  building(x, z, w, d, h, m, rotY = 0) {
    this.batch.add(facadeBox(w, h, d), m, [x, h / 2, z], [0, rotY, 0]);
    // roof parapet + rooftop clutter
    this.batch.add(new THREE.BoxGeometry(w + 0.4, 0.8, d + 0.4), this.M.darkConcrete, [x, h + 0.2, z], [0, rotY, 0]);
    const rw = Math.abs(Math.cos(rotY)) > 0.5 ? [w, d] : [d, w];
    this.collider(x, z, rw[0], rw[1], 0.2);
  }
  interact(o) { this.interactables.push(o); return o; }

  // ----------------------------------------------------------- sky & light
  buildSkyAndLights() {
    const skyGeo = new THREE.SphereGeometry(1500, 32, 16);
    this.skyU = { top: { value: new THREE.Color('#6d8fb5') }, horizon: { value: new THREE.Color('#e8a86a') }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color('#ffd7a0') }, night: { value: 0 } };
    const sky = new THREE.Mesh(skyGeo, new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night; varying vec3 vP;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        void main(){
          float h = max(vP.y, 0.0);
          vec3 c = mix(horizon, top, pow(h, 0.55));
          c = mix(c, horizon*0.7, smoothstep(0.0,-0.25,vP.y));
          float s = max(dot(normalize(vP), normalize(sunDir)), 0.0);
          c += sunCol * (pow(s, 900.0)*6.0 + pow(s, 12.0)*0.35 + pow(s,3.0)*0.12) * (1.0-night*0.85);
          // dust haze band
          c = mix(c, horizon*1.05, exp(-h*9.0)*0.35);
          // stars
          vec2 g = floor(vP.xz/(vP.y+0.25)*180.0);
          float st = step(0.9975, h21(g)) * smoothstep(0.1,0.5,h) * night;
          c += vec3(st);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    sky.renderOrder = -1; sky.frustumCulled = false;
    this.sky = sky; this.scene.add(sky);
    this.hemi = new THREE.HemisphereLight('#ffe6c8', '#6a4a32', 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffd2a0', 2.6);
    this.sun.castShadow = this.quality !== 'low';
    const sz = this.quality === 'high' ? 4096 : 2048;
    this.sun.shadow.mapSize.set(sz, sz);
    const sc = this.sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.scene.fog = new THREE.FogExp2('#d9a274', 0.0052);
  }

  // tod: 0..1 (0 = midnight). Drives sun, sky, fog, lamps, windows.
  setTime(tod, playerPos, interior) {
    const ang = (tod - 0.25) * Math.PI * 2; // sunrise 6:00
    const el = Math.sin(ang);
    const dir = new THREE.Vector3(Math.cos(ang) * 0.8, el, 0.45).normalize();
    const day = THREE.MathUtils.smoothstep(el, -0.12, 0.25);
    const dusk = Math.max(0, 1 - Math.abs(el) / 0.3) * (el > -0.2 ? 1 : 0);
    this.night = 1 - day;
    const sunCol = new THREE.Color('#ffe0b0').lerp(new THREE.Color('#ff7a3a'), dusk);
    this.skyU.sunDir.value.copy(dir.y > -0.1 ? dir : new THREE.Vector3(-dir.x, -dir.y, -dir.z));
    this.skyU.sunCol.value.copy(dir.y > -0.1 ? sunCol : new THREE.Color('#9fb4ff'));
    const topDay = new THREE.Color('#7193b8'), topDusk = new THREE.Color('#6a5a7a'), topNight = new THREE.Color('#0a1022');
    const horDay = new THREE.Color('#e6b07a'), horDusk = new THREE.Color('#ff8a4a'), horNight = new THREE.Color('#2a2238');
    const top = topNight.clone().lerp(topDay, day).lerp(topDusk, dusk * 0.6);
    const hor = horNight.clone().lerp(horDay, day).lerp(horDusk, dusk * 0.8);
    this.skyU.top.value.copy(top); this.skyU.horizon.value.copy(hor); this.skyU.night.value = this.night;
    this.scene.fog.color.copy(hor).multiplyScalar(0.92);
    if (interior) {
      this.sun.intensity = 0; this.hemi.intensity = 0.25; this.hemi.color.set('#8aa0c0'); this.hemi.groundColor.set('#201010');
    } else {
      const moon = 0.35;
      this.sun.intensity = day * 2.8 + this.night * moon;
      this.sun.color.copy(day > 0.05 ? sunCol : new THREE.Color('#8fa8ff'));
      this.hemi.intensity = 0.35 + day * 0.75;
      this.hemi.color.copy(new THREE.Color('#40507a').lerp(new THREE.Color('#ffe2c0'), day));
      this.hemi.groundColor.copy(new THREE.Color('#1a1418').lerp(new THREE.Color('#7a5236'), day));
    }
    const lp = playerPos || new THREE.Vector3();
    const sd = dir.y > 0 ? dir : new THREE.Vector3(-dir.x, Math.max(0.3, -dir.y), -dir.z);
    this.sun.position.copy(lp).addScaledVector(sd, 150); this.sun.target.position.copy(lp);
    for (const n of this.nightMats) n.m.emissiveIntensity = (n.min || 0) + this.night * (n.max - (n.min || 0));
    this.sky.position.copy(lp);
  }

  // --------------------------------------------------------------- ground
  buildGround() {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ map: TX.crackedEarth(), roughness: 1, color: '#d8b48a' }));
    g.material.map.repeat.set(220, 220);
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.root.add(g);
    // dry riverbed through the north
    const rb = new THREE.Mesh(new THREE.PlaneGeometry(600, 26), new THREE.MeshStandardMaterial({ map: TX.crackedEarth(), color: '#a88660', roughness: 1 }));
    rb.material.map.repeat.set(40, 2); rb.rotation.x = -Math.PI / 2; rb.position.set(0, 0.01, -150); rb.receiveShadow = true; this.root.add(rb);
    // world bounds
    const B = 128;
    this.colliders.push({ minX: -999, maxX: -B, minZ: -999, maxZ: 999 }, { minX: B, maxX: 900, minZ: -999, maxZ: 999 }, { minX: -999, maxX: 999, minZ: -999, maxZ: -B }, { minX: -999, maxX: 999, minZ: B, maxZ: 999 });
  }

  buildRoads() {
    const a = TX.asphalt();
    const roadMat = new THREE.MeshStandardMaterial({ map: a, roughness: 0.92 });
    a.repeat.set(1, 1);
    const roads = [[0, 0, 260, 14, 0], [0, 0, 14, 260, 0], [0, -66, 260, 10], [0, 66, 260, 10], [-66, 0, 10, 260], [66, 0, 10, 260]];
    const lineM = new THREE.MeshStandardMaterial({ color: '#d9c27a', roughness: 0.8 });
    for (const [x, z, w, d] of roads) {
      const g = new THREE.PlaneGeometry(w, d); const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 14, uv.getY(i) * d / 14);
      this.batch.add(g, roadMat, [x, 0.03, z], [-Math.PI / 2, 0, 0], null, { noShadow: true });
      // dashed centre line
      const horiz = w > d, len = horiz ? w : d;
      for (let s = -len / 2 + 2; s < len / 2; s += 8) {
        if (Math.abs(s + (horiz ? x : z)) < 9 && (horiz ? Math.abs(z) < 1 || true : true) && Math.abs(horiz ? z : x) < 1) continue;
        this.batch.add(new THREE.PlaneGeometry(horiz ? 3.5 : 0.25, horiz ? 0.25 : 3.5), lineM, horiz ? [x + s, 0.04, z] : [x, 0.04, z + s], [-Math.PI / 2, 0, 0], null, { noShadow: true });
      }
      // sidewalks along main avenues
      if (Math.abs(x) < 1 && Math.abs(z) < 1) {
        for (const side of [-1, 1]) {
          const off = (horiz ? d : w) / 2 + 2;
          for (const seg of [[-75, 100], [75, 100]]) {
            const c = seg[0], L = seg[1];
            const sg = new THREE.BoxGeometry(horiz ? L : 4, 0.18, horiz ? 4 : L); const su = sg.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) * (horiz ? L : 4) / 4, su.getY(i) * (horiz ? 4 : L) / 4);
            this.batch.add(sg, this.M.sidewalk, horiz ? [c, 0.09, side * off] : [side * off, 0.09, c], null, null, { noShadow: true });
          }
        }
      }
    }
    // central plaza paving
    const pz = new THREE.BoxGeometry(44, 0.12, 44); const pu = pz.attributes.uv; for (let i = 0; i < pu.count; i++) pu.setXY(i, pu.getX(i) * 11, pu.getY(i) * 11);
    this.batch.add(pz, this.M.sidewalk, [0, 0.06, 0], null, null, { noShadow: true });
  }

  // --------------------------------------------------------- props library
  car(x, z, rot, color, wrecked = false) {
    const body = new THREE.MeshStandardMaterial({ color, roughness: wrecked ? 0.8 : 0.35, metalness: 0.5 });
    const R = [0, rot, 0];
    const o = new THREE.Object3D(); o.position.set(x, 0, z); o.rotation.y = rot; o.updateMatrixWorld();
    const put = (geo, m, lx, ly, lz, rx = 0, rz = 0) => { const p = new THREE.Vector3(lx, ly, lz).applyMatrix4(o.matrixWorld); this.batch.add(geo, m, p, [rx, rot, rz]); };
    put(new THREE.BoxGeometry(1.9, 0.7, 4.3), body, 0, 0.75, 0);
    put(new THREE.BoxGeometry(1.7, 0.6, 2.2), body, 0, 1.35, -0.2);
    put(new THREE.BoxGeometry(1.72, 0.48, 2.0), this.M.glassV, 0, 1.36, -0.2);
    for (const [wx, wz] of [[-0.9, 1.35], [0.9, 1.35], [-0.9, -1.35], [0.9, -1.35]]) put(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12), this.M.tire, wx, wrecked && wx > 0 && wz > 0 ? 0.2 : 0.36, wz, 0, Math.PI / 2);
    this.collider(x, z, Math.abs(Math.cos(rot)) > 0.7 ? 2 : 4.4, Math.abs(Math.cos(rot)) > 0.7 ? 4.4 : 2);
  }
  truck(x, z, rot, cabColor, boxColor, label, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const add = (geo, m, px, py, pz) => { const mm = new THREE.Mesh(geo, m); mm.position.set(px, py, pz); mm.castShadow = true; mm.receiveShadow = true; g.add(mm); return mm; };
    const cab = new THREE.MeshStandardMaterial({ color: cabColor, roughness: 0.4, metalness: 0.4 });
    add(new THREE.BoxGeometry(2.4, 2.2, 2.2), cab, 0, 1.6, 3.2);
    add(new THREE.BoxGeometry(2.3, 0.9, 0.1), this.M.glassV, 0, 2.1, 4.31);
    add(new THREE.BoxGeometry(2.4, 0.5, 7.8), this.M.black, 0, 0.7, 0.2);
    for (const wz of [3.2, -0.8, -2.4]) for (const wx of [-1.1, 1.1]) { const w = add(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 14), this.M.tire, wx, 0.5, wz); w.rotation.z = Math.PI / 2; }
    if (opts.tank) {
      const tm = new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.55, metalness: 0.5 });
      const t = add(new THREE.CylinderGeometry(1.25, 1.25, 5.4, 24), tm, 0, 2.1, -0.8); t.rotation.x = Math.PI / 2;
      const capL = add(new THREE.SphereGeometry(1.25, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), tm, 0, 2.1, -3.5); capL.rotation.x = -Math.PI / 2; capL.scale.y = 0.35;
      const tt = TX.textTexture(label, { w: 1024, h: 384, bg: null, fg: '#b3201a', font: 'bold 110px Oswald, Impact, Arial' });
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.7), new THREE.MeshStandardMaterial({ map: tt, transparent: true, roughness: 0.6 })); p.position.set(1.27 * s, 2.1, -0.8); p.rotation.y = s * Math.PI / 2; g.add(p); }
      // rust streak bands
      for (const zz of [-2.6, 1.0]) { const b = add(new THREE.CylinderGeometry(1.27, 1.27, 0.12, 24), this.M.rust, 0, 2.1, zz); b.rotation.x = Math.PI / 2; }
    } else {
      add(new THREE.BoxGeometry(2.5, 2.6, 5.4), new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.5 }), 0, 2.1, -0.8);
      if (label) { const tt = TX.textTexture(label, { w: 1024, h: 256, bg: null, fg: opts.labelColor || '#d0281c', font: 'bold 120px Arial' }); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshStandardMaterial({ map: tt, transparent: true })); p.position.set(1.26 * s, 2.2, -0.8); p.rotation.y = s * Math.PI / 2; g.add(p); } }
      if (opts.stripe) { add(new THREE.BoxGeometry(2.52, 0.3, 5.42), new THREE.MeshStandardMaterial({ color: opts.stripe }), 0, 1.5, -0.8); }
    }
    if (opts.lightbar) {
      const lr = new THREE.MeshStandardMaterial({ color: '#ff2020', emissive: '#ff2020', emissiveIntensity: 2 });
      const lb = new THREE.MeshStandardMaterial({ color: '#2040ff', emissive: '#2050ff', emissiveIntensity: 2 });
      const a = add(new THREE.BoxGeometry(0.8, 0.2, 0.3), lr, -0.5, 2.8, 3.2), b = add(new THREE.BoxGeometry(0.8, 0.2, 0.3), opts.lightbar === 'rr' ? lr : lb, 0.5, 2.8, 3.2);
      this.anim.push(t => { const on = Math.sin(t * 9) > 0; lr.emissiveIntensity = on ? 3 : 0.2; lb.emissiveIntensity = on ? 0.2 : 3; });
    }
    this.root.add(g);
    if (!opts.dynamic) { const c = Math.abs(Math.cos(rot)) > 0.7; this.collider(x, z, c ? 2.8 : 8.4, c ? 8.4 : 2.8); }
    return g;
  }
  tree(x, z, s = 1, R = Math.random) {
    this.batch.add(new THREE.CylinderGeometry(0.12 * s, 0.22 * s, 4 * s, 6), this.M.deadwood, [x, 2 * s, z], [0, 0, (R() - 0.5) * 0.15]);
    for (let i = 0; i < 6; i++) {
      const a = R() * Math.PI * 2, tilt = 0.6 + R() * 0.6, len = (1.4 + R() * 1.6) * s, y = (2.2 + R() * 1.8) * s;
      const geo = new THREE.CylinderGeometry(0.03 * s, 0.08 * s, len, 4);
      const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const e = new THREE.Euler().setFromQuaternion(q);
      this.batch.add(geo, this.M.deadwood, [x + dir.x * len / 2, y + dir.y * len / 2, z + dir.z * len / 2], e);
    }
    this.collider(x, z, 0.5, 0.5);
  }
  barrel(x, z, m, h = 1.0, r = 0.35) { this.batch.add(new THREE.CylinderGeometry(r, r, h, 12), m, [x, h / 2, z]); }
  tank(x, z, r, h, m, y = 0) {
    this.batch.add(new THREE.CylinderGeometry(r, r, h, 28), m, [x, y + h / 2, z]);
    this.batch.add(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.15, 28), this.M.rust, [x, y + h * 0.66, z]);
    this.batch.add(new THREE.ConeGeometry(r * 1.02, r * 0.3, 28), m, [x, y + h + r * 0.15, z]);
    if (y === 0) this.collider(x, z, r * 1.8, r * 1.8);
  }
  tent(x, z, w, d, rot = 0, crossColor = null) {
    const h = 2.6;
    this.batch.add(new THREE.BoxGeometry(w, 1.6, d), this.M.tent, [x, 0.8, z], [0, rot, 0]);
    const roof = new THREE.CylinderGeometry(w * 0.6, w * 0.6, d, 3, 1, false);
    this.batch.add(roof, this.M.tent, [x, 1.6 + w * 0.3 * 0.5, z], [-Math.PI / 2, rot, 0], [1, 1, 0.55]);
    if (crossColor) { const s = this.sign('+', 1.2, 1.2, [x + Math.sin(rot) * (d / 2 + 0.02), 1.0, z + Math.cos(rot) * (d / 2 + 0.02)], rot, { bg: '#ffffff', fg: crossColor, font: 'bold 400px Arial', pw: 256, ph: 256, glow: 0.1 }); }
    const c = Math.abs(Math.cos(rot)) > 0.7; this.collider(x, z, c ? w : d, c ? d : w);
  }
  barrier(x, z, rot = 0, n = 4) {
    for (let i = 0; i < n; i++) {
      const px = x + Math.cos(rot) * i * 2.1, pz = z - Math.sin(rot) * i * 2.1;
      this.batch.add(new THREE.BoxGeometry(2, 0.9, 0.5), this.M.barrier, [px, 0.45, pz], [0, rot, 0]);
      this.batch.add(new THREE.BoxGeometry(2.02, 0.18, 0.52), this.M.stripeRed, [px, 0.7, pz], [0, rot, 0]);
    }
    const c = Math.abs(Math.cos(rot)) > 0.7; const L = n * 2.1;
    this.collider(x + Math.cos(rot) * (L / 2 - 1), z - Math.sin(rot) * (L / 2 - 1), c ? L : 0.6, c ? 0.6 : L);
  }
  lamp(x, z) {
    this.batch.add(new THREE.CylinderGeometry(0.08, 0.12, 7, 6), this.M.metal, [x, 3.5, z]);
    this.batch.add(new THREE.BoxGeometry(0.25, 0.12, 1.4), this.M.metal, [x, 7, z + (z > 0 ? -0.6 : 0.6) * 0]);
    this.batch.add(new THREE.BoxGeometry(0.35, 0.08, 0.6), this.M.lamp, [x, 6.92, z], null, null, { noShadow: true });
  }
  warnSign(x, z, rot, text) {
    this.batch.add(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), this.M.metal, [x, 1.3, z]);
    this.sign(text, 1.6, 1.1, [x + Math.sin(rot) * 0.06, 2.4, z + Math.cos(rot) * 0.06], rot, { bg: '#f2c21b', fg: '#111', border: '#111', font: 'bold 54px Arial', pw: 512, ph: 352 });
  }
  fountain(x, z) {
    this.batch.add(new THREE.CylinderGeometry(4, 4.2, 0.7, 32, 1, true), this.M.concrete, [x, 0.35, z]);
    this.batch.add(new THREE.CylinderGeometry(4.0, 4.0, 0.05, 32), new THREE.MeshStandardMaterial({ map: TX.crackedEarth(), color: '#9a8060' }), [x, 0.12, z]);
    this.batch.add(new THREE.TorusGeometry(4.1, 0.25, 6, 32), this.M.concrete, [x, 0.7, z], [Math.PI / 2, 0, 0]);
    this.batch.add(new THREE.CylinderGeometry(0.4, 0.6, 2.2, 10), this.M.concrete, [x, 1.1, z]);
    this.batch.add(new THREE.CylinderGeometry(1.4, 0.3, 0.4, 16), this.M.concrete, [x, 2.3, z]);
    this.collider(x, z, 8, 8);
  }

  // ------------------------------------------------------------ plaza / HQ
  buildPlaza() {
    // Command Centre entrance bunker
    const cx = 0, cz = -12;
    this.batch.add(new THREE.BoxGeometry(18, 5, 10), this.M.darkConcrete, [cx, 2.5, cz]);
    this.batch.add(new THREE.BoxGeometry(19, 0.6, 11), this.M.concrete, [cx, 5.3, cz]);
    this.batch.add(new THREE.BoxGeometry(5, 3.6, 0.3), this.M.metal, [cx, 1.8, cz + 5.05]);
    this.batch.add(new THREE.BoxGeometry(0.1, 3.6, 0.32), this.M.black, [cx, 1.8, cz + 5.1]);
    // antennas + dish
    this.batch.add(new THREE.CylinderGeometry(0.06, 0.1, 9, 6), this.M.metal, [cx - 6, 10, cz - 2]);
    this.batch.add(new THREE.CylinderGeometry(0.05, 0.08, 6, 6), this.M.metal, [cx - 4.8, 8.5, cz - 3]);
    this.batch.add(new THREE.SphereGeometry(1.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), this.M.white, [cx + 5, 6.8, cz - 1], [-0.9, 0.5, 0]);
    for (const s of [-1, 1]) { this.batch.add(new THREE.BoxGeometry(3, 1.6, 1.6), this.M.yellow, [cx + s * 7.5, 0.8, cz + 6]); } // generators
    this.collider(cx, cz, 18, 10);
    this.collider(cx - 7.5, cz + 6, 3, 1.6); this.collider(cx + 7.5, cz + 6, 3, 1.6);
    this.sign('EMERGENCY WATER\nCOMMAND CENTRE', 8, 1.8, [cx, 4.2, cz + 5.03], 0, { bg: '#151a20', fg: '#e8ecef', font: 'bold 58px Arial', pw: 640, ph: 144, glow: 0.4 });
    // rotating beacons
    const bm = new THREE.MeshStandardMaterial({ color: '#ff2a1a', emissive: '#ff2a1a', emissiveIntensity: 2 });
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), bm); b.position.set(cx + s * 4.6, 4.2, cz + 5.2); this.root.add(b); }
    this.anim.push(t => { bm.emissiveIntensity = 0.5 + Math.max(0, Math.sin(t * 5)) * 3; });
    this.beaconLight = new THREE.PointLight('#ff3020', 0, 18, 2); this.beaconLight.position.set(cx, 4, cz + 7); this.root.add(this.beaconLight);
    this.anim.push(t => { this.beaconLight.intensity = (this.inside ? 0 : 1) * (8 + Math.sin(t * 5) * 6) * (0.3 + this.night); });
    this.points.hqDoor = new THREE.Vector3(cx, 0, cz + 6.2);
    this.interact({ id: 'hqDoor', pos: new THREE.Vector3(cx, 1.5, cz + 5.3), r: 3.5, label: 'Enter the Command Centre', key: 'door' });

    // the tanker (dynamic — used in the opening cinematic)
    this.tanker = this.truck(11, 4, Math.PI, '#d8d4cc', '#e4ddd0', 'EMERGENCY\nWATER SUPPLY\n100 L', { tank: true, dynamic: true });
    this.points.tanker = new THREE.Vector3(11, 0, 4);
    this.tankerCollider = { minX: 9.4, maxX: 12.6, minZ: -0.6, maxZ: 8.6 }; this.colliders.push(this.tankerCollider);
    this.interact({ id: 'tanker', pos: new THREE.Vector3(11, 1.5, 4), r: 4.5, label: 'Inspect the emergency tanker', key: 'tanker' });
    this.warnSign(-15, 15, Math.PI * 0.75, 'WATER\nRATIONING\nIN EFFECT');
    this.warnSign(16, -16, -Math.PI * 0.25, 'NO WATER\nBEYOND\nTHIS POINT');
    for (const [x, z] of [[-18, -18], [18, 18], [-18, 18], [18, -18]]) this.lamp(x, z);
    this.plazaLight = new THREE.PointLight('#ffc070', 0, 40, 1.6); this.plazaLight.position.set(0, 8, 8); this.root.add(this.plazaLight);
    this.anim.push(() => { this.plazaLight.intensity = this.inside ? 0 : this.night * 60; });
    this.points.plaza = new THREE.Vector3(0, 0, 10);
    this.points.protest = new THREE.Vector3(-4, 0, 6);
  }

  // -------------------------------------------------------------- hospital
  buildHospital() {
    const M = this.M;
    this.building(-62, -82, 52, 22, 26, M.glass);
    this.building(-92, -58, 18, 34, 18, M.glass);
    this.building(-36, -92, 16, 16, 14, M.office);
    // emergency canopy
    this.batch.add(new THREE.BoxGeometry(18, 0.6, 8), M.white, [-62, 4.8, -67]);
    for (const x of [-70, -54]) this.batch.add(new THREE.CylinderGeometry(0.25, 0.25, 4.8, 10), M.white, [x, 2.4, -63.6]);
    this.collider(-70, -63.6, 0.6, 0.6); this.collider(-54, -63.6, 0.6, 0.6);
    this.sign('EMERGENCY', 8, 1.4, [-62, 5.6, -62.9], 0, { bg: '#c81e1e', fg: '#ffffff', font: 'bold 88px Arial', glow: 0.9 });
    this.sign('CITY GENERAL HOSPITAL', 20, 2, [-62, 22, -70.9], 0, { bg: '#f0f4f6', fg: '#1d5a8a', font: 'bold 64px Arial', pw: 1024, ph: 102, glow: 0.3 });
    const cross = this.sign('+', 4, 4, [-62, 16, -70.85], 0, { bg: '#ffffff', fg: '#d01818', font: 'bold 460px Arial', pw: 256, ph: 256, glow: 0.8 });
    this.redLight = new THREE.PointLight('#ff3030', 0, 22, 1.8); this.redLight.position.set(-62, 5, -60); this.root.add(this.redLight);
    this.anim.push(() => { this.redLight.intensity = this.inside ? 0 : 6 + this.night * 30; });
    this.truck(-50, -55, Math.PI * 0.9, '#f4f4f0', '#f4f4f0', 'AMBULANCE', { lightbar: 'rb', stripe: '#d82020', labelColor: '#d82020' });
    this.truck(-75, -54, Math.PI * 1.05, '#f4f4f0', '#f4f4f0', 'AMBULANCE', { lightbar: 'rr', stripe: '#d82020', labelColor: '#d82020' });
    this.tent(-38, -46, 6, 5, 0.2, '#d01818'); this.tent(-30, -55, 6, 5, -0.1, '#d01818'); this.tent(-42, -34, 7, 5, 0, '#d01818');
    for (let i = 0; i < 6; i++) this.barrel(-48 + i * 1.0, -38, M.blue, 1.1, 0.4);
    for (let i = 0; i < 3; i++) this.batch.add(new THREE.BoxGeometry(1.2, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: '#e8f0f4', roughness: 0.3, transparent: false }), [-48 + i * 1.4, 0.6, -36]);
    this.collider(-45.5, -37, 7, 3);
    this.batch.add(new THREE.BoxGeometry(3.5, 2, 2), M.yellow, [-84, 1, -36]); this.batch.add(new THREE.BoxGeometry(3.5, 2, 2), M.yellow, [-84, 1, -32]);
    this.collider(-84, -34, 3.6, 6);
    this.tank(-100, -34, 3.2, 7, M.white);
    this.interact({ id: 'hospTank', pos: new THREE.Vector3(-100, 2, -34), r: 5.5, label: 'Inspect hospital water storage', key: 'inspect', sector: 'hospital' });
    this.interact({ id: 'hospDoor', pos: new THREE.Vector3(-62, 1.5, -71), r: 4, label: 'Enter City General (status)', key: 'building', sector: 'hospital' });
    this.sign('HOSPITAL\nDISTRICT', 4, 2, [-20, 3, -20], Math.PI * 0.25, { bg: '#1a1f26', fg: '#ff6060', font: 'bold 70px Arial', pw: 512, ph: 256, glow: 0.4 });
    this.batch.add(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), M.metal, [-20.3, 1.5, -20.3]);
    this.points.hospital = new THREE.Vector3(-62, 0, -58);
    this.points.ward = new THREE.Vector3(-62, 0, -66);
  }

  // ----------------------------------------------------------- residential
  buildResidential() {
    const M = this.M; const apt = [M.aptA, M.aptB, M.aptC, M.aptD];
    const blocks = [[-95, 30, 18, 14, 22], [-98, 58, 16, 16, 28], [-96, 92, 20, 14, 19], [-60, 108, 22, 12, 24], [-28, 104, 14, 14, 16], [-30, 38, 12, 10, 9], [-44, 26, 10, 10, 7], [-82, 112, 14, 10, 13], [-112, 78, 10, 18, 15], [-20, 80, 10, 12, 12]];
    blocks.forEach(([x, z, w, d, h], i) => {
      this.building(x, z, w, d, h, apt[i % 4]);
      // rooftop water tanks
      for (let k = 0; k < 2; k++) this.tank(x - w / 4 + k * w / 2, z, 1.2, 1.6, M.black, h + 0.6);
      // laundry lines
      if (i % 3 === 0) for (let k = 0; k < 4; k++) this.batch.add(new THREE.BoxGeometry(0.5, 0.7, 0.02), new THREE.MeshStandardMaterial({ color: ['#c44', '#4a8', '#dd4', '#48c'][k], side: THREE.DoubleSide }), [x - 3 + k * 1.5, 4, z + d / 2 + 0.8]);
    });
    // elevated blue water tower (empty)
    const tx = -62, tz = 64;
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) this.batch.add(new THREE.CylinderGeometry(0.18, 0.22, 12, 6), M.rust, [tx + dx, 6, tz + dz]);
    for (const y of [3, 7, 11]) { this.batch.add(new THREE.BoxGeometry(4.4, 0.15, 0.15), M.rust, [tx, y, tz - 2]); this.batch.add(new THREE.BoxGeometry(4.4, 0.15, 0.15), M.rust, [tx, y, tz + 2]); }
    this.tank(tx, tz, 3.4, 5, M.blue, 12);
    this.collider(tx, tz, 5, 5);
    this.interact({ id: 'tower', pos: new THREE.Vector3(tx, 2, tz), r: 5, label: 'Inspect the water tower', key: 'inspect', sector: 'residential' });
    this.fountain(-40, 56);
    this.interact({ id: 'fountain', pos: new THREE.Vector3(-40, 1, 56), r: 6, label: 'Inspect the dry fountain', key: 'inspect', sector: 'residential' });
    // distribution station
    const dx = -24, dz = 66;
    this.batch.add(new THREE.BoxGeometry(8, 0.2, 5), M.blue, [dx, 3.2, dz]);
    for (const [a, b] of [[-3.8, -2.3], [3.8, -2.3], [-3.8, 2.3], [3.8, 2.3]]) this.batch.add(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), M.metal, [dx + a, 1.6, dz + b]);
    this.batch.add(new THREE.BoxGeometry(5, 0.9, 1.2), M.wood, [dx, 0.45, dz]);
    for (let i = 0; i < 4; i++) this.barrel(dx - 2.5 + i * 1.6, dz - 1.6, M.blue, 1.0, 0.38);
    this.collider(dx, dz, 6, 4);
    this.sign('WATER DISTRIBUTION POINT', 7, 0.8, [dx, 3.7, dz + 2.52], 0, { bg: '#1d4f9a', fg: '#fff', font: 'bold 50px Arial', pw: 768, ph: 88, glow: 0.4 });
    this.interact({ id: 'distrib', pos: new THREE.Vector3(dx, 1, dz + 1.5), r: 4, label: 'Check the distribution point', key: 'inspect', sector: 'residential' });
    this.points.queue = new THREE.Vector3(dx, 0, dz + 4);
    // residential shelter (community hall)
    this.building(-62, 34, 20, 12, 7, M.aptD);
    this.sign('RESIDENTIAL SHELTER', 9, 1.1, [-62, 5.4, 40.05], 0, { bg: '#f2ece0', fg: '#8a2a1a', font: 'bold 64px Arial', pw: 768, ph: 94, glow: 0.3 });
    this.points.shelter = new THREE.Vector3(-62, 0, 44);
    this.interact({ id: 'shelterDoor', pos: new THREE.Vector3(-62, 1.5, 40.5), r: 4, label: 'Visit the residential shelter (status)', key: 'building', sector: 'residential' });
    this.warnSign(-16, 46, Math.PI / 2, 'WATER\nSHORTAGE\nALERT');
    const R = mulberry(31);
    for (let i = 0; i < 8; i++) this.tree(-20 - R() * 90, 20 + R() * 95, 0.9 + R() * 0.6, R);
    this.sign('RESIDENTIAL\nDISTRICT', 4, 2, [-20, 3, 20], Math.PI * 0.75, { bg: '#1a1f26', fg: '#ffb547', font: 'bold 70px Arial', pw: 512, ph: 256, glow: 0.4 });
    this.batch.add(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), M.metal, [-20.3, 1.5, 20.3]);
    this.points.residential = new THREE.Vector3(-40, 0, 60);
  }

  // ------------------------------------------------------------- industry
  buildIndustrial() {
    const M = this.M;
    this.building(64, -86, 44, 24, 16, M.indus);
    this.building(100, -40, 20, 28, 10, M.indus);
    this.building(104, -92, 16, 20, 12, M.indus);
    // barrel-roof warehouse
    this.batch.add(new THREE.CylinderGeometry(9, 9, 26, 20, 1, false, 0, Math.PI), M.metal, [100, 10, -40], [Math.PI / 2, Math.PI / 2, 0], [1, 1, 0.35]);
    // chimneys
    this.chimneys = [];
    for (const [x, z, h] of [[70, -100, 38], [79, -100, 42], [88, -100, 34]]) {
      this.batch.add(new THREE.CylinderGeometry(1.4, 2, h, 16), M.concrete, [x, h / 2, z]);
      for (const y of [h - 3, h - 6]) this.batch.add(new THREE.CylinderGeometry(1.48, 1.48, 0.9, 16), M.stripeRed, [x, y, z]);
      this.chimneys.push(new THREE.Vector3(x, h, z));
      this.collider(x, z, 4, 4);
    }
    // storage tanks
    for (const [x, z] of [[32, -46], [46, -50], [32, -60]]) this.tank(x, z, 5, 11, M.metal);
    // pipeline along z=-30
    const pz = -28;
    this.batch.add(new THREE.CylinderGeometry(0.6, 0.6, 96, 14), M.pipe, [64, 2.6, pz], [0, 0, Math.PI / 2]);
    this.batch.add(new THREE.CylinderGeometry(0.35, 0.35, 96, 10), M.rust, [64, 1.4, pz + 1.6], [0, 0, Math.PI / 2]);
    for (let x = 18; x <= 110; x += 8) {
      for (const dz of [-0.9, 2.5]) this.batch.add(new THREE.BoxGeometry(0.25, 3.2, 0.25), M.rust, [x, 1.6, pz + dz]);
      this.batch.add(new THREE.BoxGeometry(0.3, 0.25, 4), M.rust, [x, 3.2, pz + 0.8]);
      this.batch.add(new THREE.TorusGeometry(0.65, 0.1, 6, 14), M.metal, [x, 2.6, pz], [0, Math.PI / 2, 0]);
    }
    this.colliders.push({ minX: 16, maxX: 112, minZ: pz - 1.2, maxZ: pz + 3 });
    this.points.leak = new THREE.Vector3(58, 2.6, pz);
    this.interact({ id: 'pipeline', pos: new THREE.Vector3(58, 1.6, pz + 3.5), r: 4.5, label: 'Inspect the pipeline joint', key: 'pipeline' });
    // control room
    this.building(30, -84, 12, 10, 6, M.office);
    this.sign('CONTROL ROOM', 6, 0.9, [30, 4.6, -78.9], 0, { bg: '#22303a', fg: '#7fd0ff', font: 'bold 64px Arial', pw: 640, ph: 96, glow: 0.6 });
    this.interact({ id: 'control', pos: new THREE.Vector3(30, 1.5, -78.6), r: 4, label: 'Access the industrial control terminal', key: 'building', sector: 'industry' });
    this.sign('KAPOOR INDUSTRIES', 14, 1.6, [64, 13, -73.9], 0, { bg: '#2a2f35', fg: '#ff9a3a', font: 'bold 70px Arial', pw: 1024, ph: 118, glow: 0.4 });
    this.truck(52, -64, Math.PI / 2, '#3a5a8a', '#9a9a9a', 'KAPOOR', { labelColor: '#ff9a3a' });
    for (let i = 0; i < 8; i++) this.batch.add(new THREE.BoxGeometry(1.2, 1.2, 1.2), M.wood, [84 + (i % 4) * 1.3, 0.6 + Math.floor(i / 4) * 1.2, -64]);
    this.collider(86, -64, 5.4, 1.4);
    this.sign('INDUSTRIAL\nDISTRICT', 4, 2, [20, 3, -20], -Math.PI * 0.25, { bg: '#1a1f26', fg: '#4fb3ff', font: 'bold 70px Arial', pw: 512, ph: 256, glow: 0.4 });
    this.batch.add(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), M.metal, [20.3, 1.5, -20.3]);
    this.points.industry = new THREE.Vector3(55, 0, -45);
  }

  // ------------------------------------------------------- public facilities
  buildPublic() {
    const M = this.M;
    // fire station facing -z (towards avenue)
    this.building(46, 30, 28, 14, 9, M.fireB);
    for (let i = 0; i < 3; i++) { this.batch.add(new THREE.BoxGeometry(5, 5, 0.2), new THREE.MeshStandardMaterial({ color: '#d8d0c0', roughness: 0.5, metalness: 0.4 }), [37 + i * 9, 2.5, 22.95]); }
    this.sign('FIRE STATION', 10, 1.4, [46, 7.2, 22.85], 0, { bg: '#f2ece0', fg: '#b3201a', font: 'bold 92px Arial', pw: 768, ph: 108, glow: 0.4 });
    this.truck(37, 16, 0.1, '#c8201a', '#c8201a', 'FIRE', { lightbar: 'rr', stripe: '#f2f2f2', labelColor: '#fff' });
    this.truck(55, 15, -0.15, '#c8201a', '#c8201a', '', { stripe: '#f2f2f2' });
    this.tank(62, 30, 2, 4, M.red);
    this.interact({ id: 'fireTank', pos: new THREE.Vector3(62, 1.5, 30), r: 4, label: 'Inspect the fire station reserve', key: 'inspect', sector: 'public' });
    // emergency shelter tents
    this.tent(82, 36, 8, 6, 0); this.tent(94, 44, 8, 6, 0.1); this.tent(82, 50, 8, 6, -0.05);
    this.sign('EMERGENCY SHELTER', 6, 0.9, [82, 3.1, 39.05], 0, { bg: '#f4efe2', fg: '#a8221a', font: 'bold 70px Arial', pw: 640, ph: 96 });
    this.interact({ id: 'pubShelter', pos: new THREE.Vector3(82, 1.5, 40), r: 4, label: 'Check the emergency shelter', key: 'building', sector: 'public' });
    // municipal building with columns
    const mx = 72, mz = 96;
    this.building(mx, mz, 36, 18, 14, M.muni);
    this.batch.add(new THREE.BoxGeometry(30, 1.2, 4), M.white, [mx, 0.6, mz - 11]);
    for (let i = 0; i < 8; i++) this.batch.add(new THREE.CylinderGeometry(0.55, 0.65, 10, 14), M.white, [mx - 13 + i * 3.7, 6.2, mz - 11]);
    this.batch.add(new THREE.BoxGeometry(31, 1.2, 4.4), M.white, [mx, 11.8, mz - 11]);
    this.batch.add(new THREE.CylinderGeometry(9, 9, 31, 3), M.white, [mx, 14, mz - 11], [0, 0, Math.PI / 2], [0.35, 1, 0.24]);
    this.batch.add(new THREE.SphereGeometry(5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.white, [mx, 14.6, mz]);
    this.collider(mx, mz - 11, 31, 4);
    this.batch.add(new THREE.CylinderGeometry(0.08, 0.08, 10, 6), M.metal, [mx + 22, 5, mz - 14]);
    const flagT = TX.textTexture('', { w: 96, h: 64, bg: '#ff9933' });
    { const c = flagT.image.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 21, 96, 22); c.fillStyle = '#138808'; c.fillRect(0, 43, 96, 21); c.strokeStyle = '#000080'; c.lineWidth = 2; c.beginPath(); c.arc(48, 32, 8, 0, 7); c.stroke(); flagT.needsUpdate = true; }
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6, 8, 1), new THREE.MeshStandardMaterial({ map: flagT, side: THREE.DoubleSide }));
    flag.position.set(mx + 23.2, 9.1, mz - 14); this.root.add(flag);
    const fp = flag.geometry.attributes.position, base = fp.array.slice();
    this.anim.push(t => { for (let i = 0; i < fp.count; i++) { const x = base[i * 3]; fp.setZ(i, Math.sin(x * 2.5 - t * 4) * 0.15 * (x + 1.2)); } fp.needsUpdate = true; });
    this.sign('MUNICIPAL CORPORATION', 14, 1.3, [mx, 13.4, mz - 13.25], 0, { bg: null, fg: '#5a4a2a', font: 'bold 72px Georgia', pw: 1024, ph: 96 });
    this.interact({ id: 'muni', pos: new THREE.Vector3(mx, 1.5, mz - 13), r: 5, label: 'Enter the Municipal Corporation (status)', key: 'building', sector: 'public' });
    // supply centre
    this.building(30, 92, 16, 14, 7, M.office);
    this.sign('EMERGENCY SUPPLY CENTRE', 9, 0.9, [30, 5.6, 84.95], 0, { bg: '#20462a', fg: '#e6ffe8', font: 'bold 60px Arial', pw: 896, ph: 90, glow: 0.4 });
    for (let i = 0; i < 6; i++) this.batch.add(new THREE.BoxGeometry(1.1, 1.1, 1.1), M.wood, [24 + i * 1.3, 0.55, 82]);
    this.collider(27.5, 82, 8, 1.4);
    this.barrier(24, 60, 0, 5); this.barrier(90, 70, Math.PI / 2, 4);
    // gathering plinth
    this.batch.add(new THREE.BoxGeometry(3, 2, 3), M.concrete, [60, 1, 66]); this.batch.add(new THREE.CylinderGeometry(0.6, 0.7, 3, 10), M.darkConcrete, [60, 3.5, 66]);
    this.collider(60, 66, 3, 3);
    this.sign('PUBLIC FACILITIES\nDISTRICT', 4, 2, [20, 3, 20], Math.PI * 1.25, { bg: '#1a1f26', fg: '#5fe08a', font: 'bold 62px Arial', pw: 512, ph: 256, glow: 0.4 });
    this.batch.add(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), M.metal, [20.3, 1.5, 20.3]);
    this.points.public = new THREE.Vector3(55, 0, 40);
  }

  // ----------------------------------------------- shared city clutter
  buildStreetLife() {
    const R = mulberry(77);
    const colors = ['#8a3a2a', '#3a4a6a', '#a8a090', '#5a6a4a', '#2a2a2a', '#b8a070', '#6a2a3a'];
    const carSpots = [[-30, 3, 1.57], [-48, -3.5, -1.5], [30, -3.5, 1.6], [92, 3, -1.55], [-100, 2, 1.4], [3.5, 40, 0.1], [-3, 95, 3.1], [3, -50, 0], [-3.5, -100, 3.2], [66, 30, 0.05], [-66, -20, 3.1], [-63, 88, 0.2], [68, -100, 0.1], [40, 66, 1.6], [-40, -66, -1.6]];
    for (const [x, z, r] of carSpots) this.car(x, z, r, colors[Math.floor(R() * colors.length)], R() < 0.6);
    for (let i = -120; i <= 120; i += 22) { if (Math.abs(i) < 24) continue; this.lamp(i, 10.5); this.lamp(i, -10.5); this.lamp(10.5, i); this.lamp(-10.5, i); }
    // dead trees along avenues
    for (let i = -118; i <= 118; i += 17) { if (Math.abs(i) < 26) continue; if (R() < 0.7) this.tree(i + R() * 4, 12.5 + R(), 0.9 + R() * 0.5, R); if (R() < 0.7) this.tree(i + R() * 4, -12.5 - R(), 0.9 + R() * 0.5, R); if (R() < 0.6) this.tree(12.5 + R(), i, 0.9 + R() * 0.5, R); if (R() < 0.6) this.tree(-12.5 - R(), i, 0.9 + R() * 0.5, R); }
    this.barrier(-6, -40, 0, 3); this.barrier(40, -6.2, Math.PI / 2, 2); this.barrier(-120, -6, Math.PI / 2, 6); this.barrier(120, -6, Math.PI / 2, 6);
    this.warnSign(-12, -40, 0, 'BURST MAIN\nROAD\nCLOSED');
    this.warnSign(30, 12, Math.PI, 'DAILY\nLIMIT\n2 L / PERSON');
    // dry grass tufts (instanced)
    const tuft = new THREE.ConeGeometry(0.12, 0.32, 4);
    const inst = new THREE.InstancedMesh(tuft, this.M.dryGrass, 900);
    const m4 = new THREE.Matrix4(); let n = 0;
    for (let i = 0; i < 900; i++) { const x = (R() - 0.5) * 250, z = (R() - 0.5) * 250; if (Math.abs(x) < 10 || Math.abs(z) < 10) continue; m4.compose(new THREE.Vector3(x, 0.25, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 3, 0)), new THREE.Vector3(1, 0.5 + R(), 1)); inst.setMatrixAt(n++, m4); }
    inst.count = n; this.root.add(inst);
    // broken water pipes sticking out of ground
    for (const [x, z] of [[-14, -30], [16, 50], [-50, -14], [40, -16]]) { this.batch.add(new THREE.CylinderGeometry(0.3, 0.3, 4, 10), this.M.rust, [x, 0.4, z], [0.2, 0, Math.PI / 2.3]); }
  }

  buildSkyline() {
    const R = mulberry(5);
    for (let i = 0; i < 110; i++) {
      const a = R() * Math.PI * 2, d = 170 + R() * 220;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = 15 + R() * R() * 90, w = 12 + R() * 20;
      this.batch.add(facadeBox(w, h, w), this.M.skyline, [x, h / 2, z], [0, R() * 3, 0], null, { noShadow: true });
    }
    // distant hazy mountains
    const mm = new THREE.MeshLambertMaterial({ color: '#8a6a5a' });
    for (let i = 0; i < 14; i++) { const a = -Math.PI * 0.9 + i * 0.13 + R() * 0.05; const d = 900; this.batch.add(new THREE.ConeGeometry(120 + R() * 140, 90 + R() * 120, 6), mm, [Math.cos(a) * d, 30, Math.sin(a) * d], [0, R() * 3, 0], null, { noShadow: true }); }
  }

  // ------------------------------------------------ underground command centre
  // Bright, clean operations room (reference: new command-centre image). Every
  // station is interactive and wired to an existing game system.
  buildInterior() {
    const O = INTERIOR_ORIGIN; const g = new THREE.Group(); g.position.copy(O); this.scene.add(g); this.interior = g;
    const W = 30, D = 24, H = 7.6;
    const B = new Batcher();
    const wallM = new THREE.MeshStandardMaterial({ map: lightPanelTexture(), roughness: 0.55, metalness: 0.08 });
    const trimM = new THREE.MeshStandardMaterial({ color: '#9fb0bf', roughness: 0.4, metalness: 0.4 });
    const whiteM = new THREE.MeshStandardMaterial({ color: '#d5dbe0', roughness: 0.45, metalness: 0.1 });
    const greyM = new THREE.MeshStandardMaterial({ color: '#b9c2ca', roughness: 0.45, metalness: 0.35 });
    const darkM = new THREE.MeshStandardMaterial({ color: '#2b333b', roughness: 0.4, metalness: 0.5 });
    const yellowM = new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.6, emissive: '#3a2a00', emissiveIntensity: 0.4 });
    // floor + ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: lightFloorTexture(W / 3, D / 3), roughness: 0.32, metalness: 0.25 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.025; floor.receiveShadow = true; g.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: ceilingTexture(W / 4, D / 4), roughness: 0.8 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
    // walls (west wall has an observation window between z -10.4 and -2.6)
    const wz0 = -10.4, wz1 = -2.6, wy0 = 1.3, wy1 = 5.2;
    const walls = [[0, H / 2, -D / 2, W, H, 0.3], [0, H / 2, D / 2, W, H, 0.3], [W / 2, H / 2, 0, 0.3, H, D],
      [-W / 2, H / 2, (wz1 + D / 2) / 2, 0.3, H, D / 2 - wz1], [-W / 2, H / 2, (-D / 2 + wz0) / 2, 0.3, H, wz0 + D / 2],
      [-W / 2, wy0 / 2, (wz0 + wz1) / 2, 0.3, wy0, wz1 - wz0], [-W / 2, (wy1 + H) / 2, (wz0 + wz1) / 2, 0.3, H - wy1, wz1 - wz0]];
    for (const [x, y, z, w, h, d] of walls) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallM); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); }
    // chamfered ceiling edges + skirting + trim lines (the clean "spaceship" look)
    B.add(new THREE.BoxGeometry(W, 1.3, 0.12), whiteM, [0, H - 0.45, -D / 2 + 0.45], [-Math.PI / 4, 0, 0], null, { noShadow: true });
    B.add(new THREE.BoxGeometry(W, 1.3, 0.12), whiteM, [0, H - 0.45, D / 2 - 0.45], [Math.PI / 4, 0, 0], null, { noShadow: true });
    for (const sx of [-1, 1]) B.add(new THREE.BoxGeometry(0.12, 1.3, D), whiteM, [sx * (W / 2 - 0.45), H - 0.45, 0], [0, 0, sx * Math.PI / 4], null, { noShadow: true });
    B.add(new THREE.BoxGeometry(W, 0.25, 0.08), trimM, [0, 0.12, -D / 2 + 0.17], null, null, { noShadow: true });
    B.add(new THREE.BoxGeometry(W, 0.25, 0.08), trimM, [0, 0.12, D / 2 - 0.17], null, null, { noShadow: true });
    for (const sx of [-1, 1]) B.add(new THREE.BoxGeometry(0.08, 0.25, D), trimM, [sx * (W / 2 - 0.17), 0.12, 0], null, null, { noShadow: true });
    B.add(new THREE.BoxGeometry(W, 0.06, 0.06), trimM, [0, 1.2, -D / 2 + 0.17], null, null, { noShadow: true });
    // structural ribs on the long walls
    for (const z of [-6, 0, 6]) for (const sx of [-1, 1]) if (!(sx < 0 && z === -6)) B.add(new THREE.BoxGeometry(0.35, H, 0.5), whiteM, [sx * (W / 2 - 0.3), H / 2, z === 0 ? (sx < 0 ? 5.2 : -3.4) : z], null, null, { noShadow: true });
    // recessed ceiling light panels
    const lightM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#eaf4ff', emissiveIntensity: 1.25 });
    for (const x of [-9, -3, 3, 9]) for (const z of [-7, -1, 5]) { B.add(new THREE.BoxGeometry(3.6, 0.06, 0.7), lightM, [x, H - 0.04, z], [0, 0.35, 0], null, { noShadow: true }); }
    // yellow floor safety markings
    const line = (x, z, w, d) => B.add(new THREE.BoxGeometry(w, 0.012, d), yellowM, [x, 0.008, z], null, null, { noShadow: true });
    line(0, -3.9, 9, 0.12); line(-4.5, -6.2, 0.12, 4.6); line(4.5, -6.2, 0.12, 4.6);
    line(-13.2, -8, 0.12, 7); line(13.2, -8, 0.12, 7); line(-13.2, 8, 0.12, 7); line(13.2, 8, 0.12, 7);
    line(-2, 10.5, 0.12, 3); line(2, 10.5, 0.12, 3);
    B.build(g);

    // ---- lighting: clean cool light with a restrained red emergency accent
    this.inLights = [];
    const hemi = new THREE.HemisphereLight('#f4f8ff', '#8a949e', 0.62); g.add(hemi); this.inLights.push(hemi);
    const amb = new THREE.PointLight('#e8f1ff', 26, 34, 1.3); amb.position.set(0, H - 1, 0); g.add(amb); this.inLights.push(amb);
    this.redAlarm = new THREE.PointLight('#ff2010', 10, 30, 1.6); this.redAlarm.position.set(0, H - 1, -8); g.add(this.redAlarm); this.inLights.push(this.redAlarm);
    const mapLight = new THREE.PointLight('#40c0ff', 16, 10, 1.6); mapLight.position.set(0, 3.2, 1); g.add(mapLight); this.inLights.push(mapLight);
    this.inLights.forEach(l => { l.userData.base = l.intensity; l.intensity = 0; });
    this.alarmMat = new THREE.MeshStandardMaterial({ color: '#ff2020', emissive: '#ff1a10', emissiveIntensity: 1 });
    for (const [x, z] of [[-W / 2 + 0.35, -11.5], [W / 2 - 0.35, -11.5], [-W / 2 + 0.35, 11.5], [W / 2 - 0.35, 11.5]]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12), this.alarmMat); a.position.set(x, H - 1.5, z); g.add(a); }
    this.alarmLevel = 0.3;
    this.anim.push(t => { const s = 0.5 + 0.5 * Math.sin(t * (this.alarmLevel > 0.6 ? 7 : 2.5)); this.alarmMat.emissiveIntensity = 0.3 + s * 3 * this.alarmLevel; this.redAlarm.intensity = this.inHQ ? (1 + s * 18 * this.alarmLevel) : 0; });

    // ---- north wall: big city water-distribution map + two flanking displays
    this.wallMap = this.canvasScreen(1640, 800, 13.6, 6.63, [0, 4.15, -D / 2 + 0.22], 0, g);
    this.wallMap.mesh.material.emissiveIntensity = 0.95;
    this.mainScreen = this.canvasScreen(1024, 512, 5.4, 2.7, [-10.9, 4.6, -D / 2 + 0.22], 0, g);
    this.alertScreen = this.canvasScreen(1024, 512, 5.4, 2.7, [10.9, 4.6, -D / 2 + 0.22], 0, g);
    // side-wall sector displays (hospital, residential on west; industry, public on east)
    this.sectorScreens = [];
    const sp = [[-W / 2 + 0.22, 2.4, Math.PI / 2], [-W / 2 + 0.22, 8.4, Math.PI / 2], [W / 2 - 0.22, -6.4, -Math.PI / 2], [W / 2 - 0.22, 6.4, -Math.PI / 2]];
    sp.forEach(([x, z, r]) => this.sectorScreens.push(this.canvasScreen(512, 320, 4.6, 2.875, [x, 4.1, z], r, g)));

    // ---- observation window (west wall)
    {
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(wz1 - wz0, wy1 - wy0), new THREE.MeshBasicMaterial({ map: skylineTexture(), toneMapped: true }));
      glass.position.set(-W / 2 - 0.05, (wy0 + wy1) / 2, (wz0 + wz1) / 2); glass.rotation.y = Math.PI / 2; g.add(glass);
      const fm = new THREE.MeshStandardMaterial({ color: '#c7d0d8', roughness: 0.35, metalness: 0.5 });
      const fr = [[0, wy0, (wz0 + wz1) / 2, 0.5, 0.22, wz1 - wz0 + 0.4], [0, wy1, (wz0 + wz1) / 2, 0.5, 0.22, wz1 - wz0 + 0.4], [0, (wy0 + wy1) / 2, wz0, 0.5, wy1 - wy0, 0.22], [0, (wy0 + wy1) / 2, wz1, 0.5, wy1 - wy0, 0.22], [0, (wy0 + wy1) / 2, (wz0 + wz1) / 2, 0.2, wy1 - wy0, 0.08]];
      for (const [x, y, z, w, h, d] of fr) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), fm); m.position.set(-W / 2 + 0.2 + x, y, z); g.add(m); }
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, wz1 - wz0 + 0.4), whiteM); sill.position.set(-W / 2 + 0.4, wy0 + 0.1, (wz0 + wz1) / 2); g.add(sill);
    }

    // ---- central circular holographic command table
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4, 1, 48), new THREE.MeshStandardMaterial({ color: '#c4ccd3', roughness: 0.35, metalness: 0.4 })); base.position.set(0, 0.5, 1); g.add(base);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(4.02, 4.02, 0.12, 48, 1, true), new THREE.MeshStandardMaterial({ color: '#40c0ff', emissive: '#40c0ff', emissiveIntensity: 1.6 })); band.position.set(0, 0.25, 1); g.add(band);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.08, 8, 64), new THREE.MeshStandardMaterial({ color: '#40c0ff', emissive: '#40c0ff', emissiveIntensity: 2 })); rim.rotation.x = Math.PI / 2; rim.position.set(0, 1.02, 1); g.add(rim);
    this.mapCanvas = document.createElement('canvas'); this.mapCanvas.width = 512; this.mapCanvas.height = 512;
    this.mapTex = new THREE.CanvasTexture(this.mapCanvas); this.mapTex.colorSpace = THREE.SRGBColorSpace;
    const mapM = new THREE.MeshStandardMaterial({ map: this.mapTex, emissiveMap: this.mapTex, emissive: '#fff', emissiveIntensity: 1.1, transparent: true });
    const mp = new THREE.Mesh(new THREE.CircleGeometry(3.5, 48), mapM); mp.rotation.x = -Math.PI / 2; mp.position.set(0, 1.03, 1); g.add(mp);
    this.holoCols = {};
    const hc = { hospital: [-1.4, -0.4], industry: [1.4, -0.4], residential: [-1.4, 2.4], public: [1.4, 2.4] };
    for (const k in hc) { const m = new THREE.MeshBasicMaterial({ color: '#40ff80', transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 20, 1, true), m); c.position.set(hc[k][0], 1.5, hc[k][1]); g.add(c); this.holoCols[k] = c; }
    {
      const rings = [3.1, 2.5, 1.8].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 80), new THREE.MeshBasicMaterial({ color: i === 1 ? '#7fe8ff' : '#40c0ff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); m.rotation.x = Math.PI / 2; m.position.set(0, 1.35 + i * 0.35, 1); g.add(m); return m; });
      this.anim.push(t => rings.forEach((m, i) => { m.rotation.z = t * (0.2 + i * 0.12) * (i % 2 ? -1 : 1); m.position.y = 1.35 + i * 0.35 + Math.sin(t * 1.2 + i) * 0.05; m.material.opacity = 0.4 + Math.sin(t * 2 + i) * 0.15; }));
    }
    this.colliders.push({ minX: O.x - 4, maxX: O.x + 4, minZ: O.z - 3, maxZ: O.z + 5 });

    // ---- water allocation console (foreground operator console facing the wall map)
    {
      const body = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 1.4), whiteM); body.position.set(0, 0.5, -6.3); g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 1.2), greyM); top.position.set(0, 1.08, -6.1); top.rotation.x = 0.22; g.add(top);
      const wings = [-1, 1].map(sx => { const w = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 1.2), whiteM); w.position.set(sx * 3.2, 0.48, -5.9); w.rotation.y = -sx * 0.45; g.add(w); return w; });
      void wings;
      this.termScreen = this.canvasScreen(512, 256, 2.4, 1.2, [0, 1.62, -6.75], 0, g); this.termScreen.mesh.rotation.x = -0.3;
      const btnCols = ['#ff4b4b', '#5fe08a', '#45c6ff', '#ffb547', '#ffffff'];
      for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.14), new THREE.MeshStandardMaterial({ color: '#222', emissive: btnCols[i % 5], emissiveIntensity: 1.2 })); b.position.set(-2.2 + (i % 5) * 0.22, 1.16, -6.05 + Math.floor(i / 5) * 0.22); g.add(b); }
      for (const x of [1.5, 2.05]) { const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 20), new THREE.MeshStandardMaterial({ map: TX.textTexture('◔', { w: 64, h: 64, bg: '#f4f6f8', fg: '#c62828', font: 'bold 50px Arial' }), roughness: 0.4 })); gauge.position.set(x, 1.17, -6.05); g.add(gauge); }
      const kb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.36), darkM); kb.position.set(0, 1.17, -5.75); kb.rotation.x = 0.22; g.add(kb);
      this.colliders.push({ minX: O.x - 4.2, maxX: O.x + 4.2, minZ: O.z - 7.1, maxZ: O.z - 5.3 });
      this.label('WATER ALLOCATION CONSOLE', [0, 0.62, -5.58], 0, g, 3.4);
    }

    // ---- operator workstations along both walls, each with a real function
    this.stationScreens = {};
    const stations = [
      { id: 'aqua', x: -9.3, z: -6, r: Math.PI / 2, label: 'AQUA INTELLIGENCE', color: '#00c7fd' },
      { id: 'intel', x: -9.3, z: 0, r: Math.PI / 2, label: 'CLASSIFIED INVESTIGATION', color: '#ff6a5a' },
      { id: 'comms', x: -9.3, z: 6, r: Math.PI / 2, label: 'COMMUNICATIONS', color: '#5fe08a' },
      { id: 'time', x: 9.3, z: -6, r: -Math.PI / 2, label: 'TIME CONTROL', color: '#ffb547' },
      { id: 'ops', x: 9.3, z: 6, r: -Math.PI / 2, label: 'EMERGENCY OPERATIONS', color: '#ff4b4b' },
    ];
    for (const st of stations) {
      const { x, z, r } = st; const fx = Math.sin(r), fz = Math.cos(r); // local +z → facing into the room
      const d = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 1.1), whiteM); d.position.set(x, 0.45, z); d.rotation.y = r; g.add(d);
      const dt = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.06, 1.2), greyM); dt.position.set(x, 0.93, z); dt.rotation.y = r; g.add(dt);
      const scr = this.canvasScreen(512, 300, 1.9, 1.11, [x - fx * 0.3, 1.62, z - fz * 0.3], r, g);
      this.stationScreens[st.id] = scr;
      for (const o of [-1.25, 1.25]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.05), new THREE.MeshStandardMaterial({ color: '#0a1a2a', emissive: st.color, emissiveIntensity: 0.35 })); m.position.set(x - fx * 0.3 + fz * o, 1.3, z - fz * 0.3 - fx * o); m.rotation.y = r; g.add(m); }
      const kb = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 0.32), darkM); kb.position.set(x + fx * 0.15, 0.98, z + fz * 0.15); kb.rotation.y = r; g.add(kb);
      this.label(st.label, [x - fx * 0.55, 2.6, z - fz * 0.55], r, g, 2.6, st.color);
      this.colliders.push({ minX: O.x + x - 0.9, maxX: O.x + x + 0.9, minZ: O.z + z - 1.8, maxZ: O.z + z + 1.8 });
    }

    // ---- City Water Network Monitor (east wall, between the two sector displays)
    {
      const con = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1, 3.4), whiteM); con.position.set(13.9, 0.5, 0); g.add(con);
      for (const z of [-1.5, 1.5]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), greyM); post.position.set(14.5, 2.1, z); g.add(post); }
      this.netScreen = this.canvasScreen(1000, 600, 3.4, 2.04, [14.38, 2.45, 0], -Math.PI / 2, g);
      this.netScreen.mesh.material.emissiveIntensity = 1;
      this.label('CITY WATER NETWORK MONITOR', [14.4, 3.85, 0], -Math.PI / 2, g, 3.2);
      this.colliders.push({ minX: O.x + 13.1, maxX: O.x + 15, minZ: O.z - 1.9, maxZ: O.z + 1.9 });
    }

    // ---- industrial utility cabinets, electrical box, extinguisher, pipework (east wall)
    this.buildUtilities(g, W, D, H, { whiteM, greyM, darkM });

    // ---- AQUA hologram pedestal
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 0.4, 24), whiteM); ped.position.set(-6, 0.2, 7.5); g.add(ped);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 6, 40), new THREE.MeshBasicMaterial({ color: '#50e0ff' })); ring.rotation.x = Math.PI / 2; ring.position.set(-6, 0.42, 7.5); g.add(ring);
    this.advisorHolo = this.buildHoloFigure(); this.advisorHolo.position.set(-6, 0.45, 7.5); this.advisorHolo.rotation.y = Math.PI * 0.8; g.add(this.advisorHolo);
    this.colliders.push({ minX: O.x - 7, maxX: O.x - 5, minZ: O.z + 6.5, maxZ: O.z + 8.5 });

    // ---- exit to the surface
    const door = new THREE.Mesh(new THREE.BoxGeometry(3, 3.6, 0.2), greyM); door.position.set(0, 1.8, D / 2 - 0.2); g.add(door);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.04, 3.4, 0.22), darkM); seam.position.set(0, 1.8, D / 2 - 0.2); g.add(seam);
    const df = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.1), new THREE.MeshStandardMaterial({ map: hazardFrameTexture(), roughness: 0.7 })); df.position.set(0, 2.05, D / 2 - 0.16); df.rotation.y = Math.PI; g.add(df);
    door.position.z = D / 2 - 0.3; seam.position.z = D / 2 - 0.31;
    const exT = TX.textTexture('EXIT ▲ SURFACE', { w: 320, h: 80, bg: '#0a6a2a', fg: '#fff', font: 'bold 40px Arial' });
    const exitS = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), new THREE.MeshStandardMaterial({ map: exT, emissive: '#ffffff', emissiveIntensity: 0.6, emissiveMap: exT }));
    exitS.position.set(0, 4.45, D / 2 - 0.35); exitS.rotation.y = Math.PI; g.add(exitS);

    // ---- interior bounds + interaction points
    this.colliders.push({ minX: O.x - 50, maxX: O.x - W / 2 + 0.6, minZ: O.z - 50, maxZ: O.z + 50 }, { minX: O.x + W / 2 - 0.6, maxX: O.x + 50, minZ: O.z - 50, maxZ: O.z + 50 }, { minX: O.x - 50, maxX: O.x + 50, minZ: O.z - 50, maxZ: O.z - D / 2 + 0.6 }, { minX: O.x - 50, maxX: O.x + 50, minZ: O.z + D / 2 - 0.6, maxZ: O.z + 50 });
    const P = (x, y, z) => new THREE.Vector3(O.x + x, y, O.z + z);
    this.interact({ id: 'terminal', pos: P(0, 1.2, -5.3), r: 3, label: 'Water Allocation Console (open the City Control Panel)', key: 'terminal' });
    this.interact({ id: 'maptable', pos: P(0, 1.2, 5.2), r: 3, label: 'Holographic command table (interactive city map)', key: 'map' });
    this.interact({ id: 'maptable2', pos: P(0, 1.2, -3.2), r: 2.4, label: 'Holographic command table (interactive city map)', key: 'map' });
    this.interact({ id: 'aquaDesk', pos: P(-8.2, 1.2, -6), r: 2.8, label: 'AQUA Intelligence terminal', key: 'advisor' });
    this.interact({ id: 'intelDesk', pos: P(-8.2, 1.2, 0), r: 2.8, label: 'Classified Investigation terminal', key: 'investigate' });
    this.interact({ id: 'commsDesk', pos: P(-8.2, 1.2, 6), r: 2.8, label: 'Communications station (radio & decision log)', key: 'log' });
    this.interact({ id: 'timeDesk', pos: P(8.2, 1.2, -6), r: 2.8, label: 'Time Control console', key: 'time' });
    this.interact({ id: 'opsDesk', pos: P(8.2, 1.2, 6), r: 2.8, label: 'Emergency Operations console', key: 'ops' });
    this.interact({ id: 'netmon', pos: P(12.6, 1.2, 0), r: 3, label: 'City Water Network Monitor', key: 'monitor' });
    this.interact({ id: 'advisor', pos: P(-6, 1.4, 7.5), r: 3, label: 'Talk to AQUA, the AI Emergency Advisor', key: 'advisor' });
    this.interact({ id: 'exit', pos: P(0, 1.5, D / 2 - 0.8), r: 3, label: 'Exit to the surface', key: 'exit' });
    this.points.interiorSpawn = P(0, 0, D / 2 - 2.5);
    this.points.interiorCam = P(0, 0, 0);
  }

  // small glowing sign above a station
  label(text, pos, rotY, parent, w = 2.6, color = '#45c6ff') {
    const t = TX.textTexture(text, { w: 1024, h: 128, bg: '#16222e', fg: color, font: 'bold 58px Oswald, Arial' });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 8), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.75 }));
    m.position.set(...pos); m.rotation.y = rotY; parent.add(m); return m;
  }

  buildUtilities(g, W, D, H, { whiteM, greyM, darkM }) {
    const B = new Batcher();
    const cab = new THREE.MeshStandardMaterial({ color: '#c3cbd2', roughness: 0.4, metalness: 0.5 });
    const pipe = new THREE.MeshStandardMaterial({ color: '#8d989f', roughness: 0.35, metalness: 0.75 });
    const ex = W / 2 - 0.2;
    // two tall cabinets in each east corner
    for (const z0 of [-10.4, 9.6]) for (let i = 0; i < 2; i++) {
      const z = z0 + i * 0.9;
      B.add(new THREE.BoxGeometry(0.7, 2.3, 0.86), cab, [ex - 0.35, 1.15, z]);
      B.add(new THREE.BoxGeometry(0.02, 2.1, 0.02), darkM, [ex - 0.71, 1.15, z], null, null, { noShadow: true });
      for (let v = 0; v < 4; v++) B.add(new THREE.BoxGeometry(0.02, 0.03, 0.5), darkM, [ex - 0.71, 0.3 + v * 0.08, z], null, null, { noShadow: true });
    }
    // electrical box with conduit
    B.add(new THREE.BoxGeometry(0.25, 0.9, 0.7), cab, [ex - 0.12, 2.1, -3.4]);
    B.add(new THREE.CylinderGeometry(0.04, 0.04, H - 2.55, 8), pipe, [ex - 0.08, (H + 2.55) / 2, -3.25], null, null, { noShadow: true });
    B.add(new THREE.CylinderGeometry(0.04, 0.04, 1.65, 8), pipe, [ex - 0.08, 0.83, -3.55], null, null, { noShadow: true });
    // pipe runs: vertical risers + horizontal header with elbows, like the reference
    for (const z of [-8.9, -8.55]) B.add(new THREE.CylinderGeometry(0.11, 0.11, H - 0.6, 12), pipe, [ex - 0.2, (H - 0.6) / 2 + 0.1, z], null, null, { noShadow: true });
    B.add(new THREE.CylinderGeometry(0.13, 0.13, D - 1.2, 12), pipe, [ex - 0.22, H - 0.75, 0], [Math.PI / 2, 0, 0], null, { noShadow: true });
    B.add(new THREE.CylinderGeometry(0.09, 0.09, D - 1.2, 12), pipe, [ex - 0.2, H - 1.1, 0], [Math.PI / 2, 0, 0], null, { noShadow: true });
    for (let z = -10; z <= 10; z += 2.5) B.add(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 12), darkM, [ex - 0.22, H - 0.75, z], [Math.PI / 2, 0, 0], null, { noShadow: true });
    // ceiling cable trays
    for (const x of [-5.5, 5.5]) B.add(new THREE.BoxGeometry(0.6, 0.08, D - 1), greyM, [x, H - 0.55, 0], null, null, { noShadow: true });
    B.build(g);
    // fire extinguisher + sign
    const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.62, 14), new THREE.MeshStandardMaterial({ color: '#c62828', roughness: 0.35, metalness: 0.3 })); ext.position.set(ex - 0.2, 0.95, -4.6); g.add(ext);
    const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 8), darkM); nz.position.set(ex - 0.2, 1.33, -4.6); g.add(nz);
    const fs = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), new THREE.MeshStandardMaterial({ map: TX.textTexture('🧯', { w: 96, h: 128, bg: '#d32f2f', fg: '#fff', font: '64px Arial' }) })); fs.position.set(ex - 0.03, 1.75, -4.6); fs.rotation.y = -Math.PI / 2; g.add(fs);
    const warn = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshStandardMaterial({ map: TX.textTexture('⚠', { w: 128, h: 128, bg: '#f2c230', fg: '#111', font: 'bold 96px Arial' }) })); warn.position.set(ex - 0.72, 1.85, -10); warn.rotation.y = -Math.PI / 2; g.add(warn);
    const warn2 = warn.clone(); warn2.position.z = 10; g.add(warn2);
    const O = INTERIOR_ORIGIN;
    this.colliders.push({ minX: O.x + ex - 0.8, maxX: O.x + 20, minZ: O.z - 11, maxZ: O.z - 9.2 }, { minX: O.x + ex - 0.8, maxX: O.x + 20, minZ: O.z + 9.1, maxZ: O.z + 11 });
  }


  buildHoloFigure() {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: '#4fdcff', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true });
    const m2 = new THREE.MeshBasicMaterial({ color: '#4fdcff', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
    const parts = [[new THREE.SphereGeometry(0.16, 14, 12), 0, 1.65, 0, [0.9, 1.1, 1]], [new THREE.CapsuleGeometry(0.17, 0.42, 4, 12), 0, 1.2, 0, [1, 1, 0.65]], [new THREE.CylinderGeometry(0.16, 0.32, 0.8, 16, 1, true), 0, 0.6, 0, [1, 1, 0.8]]];
    for (const [geo, x, y, z, s] of parts) { for (const mm of [m, m2]) { const p = new THREE.Mesh(geo, mm); p.position.set(x, y, z); p.scale.set(...s); g.add(p); } }
    const t0 = performance.now();
    this.anim.push(t => { g.position.y = 0.45 + Math.sin(t * 1.5) * 0.04; g.rotation.y += 0.004; m.opacity = 0.32 + Math.sin(t * 13) * 0.05 + (Math.random() < 0.02 ? -0.2 : 0); });
    return g;
  }

  canvasScreen(cw, ch, w, h, pos, rotY, parent) {
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#fff', emissiveIntensity: 1.2, roughness: 0.4 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.position.set(...pos); mesh.rotation.y = rotY; parent.add(mesh);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.15), new THREE.MeshStandardMaterial({ color: '#111418', metalness: 0.6, roughness: 0.4 }));
    frame.position.copy(mesh.position); frame.rotation.y = rotY; frame.translateZ(-0.09); parent.add(frame);
    return { canvas: c, ctx: c.getContext('2d'), tex: t, mesh };
  }

  // ----------------------------------------------------------- particles
  buildParticles() {
    // drifting dust around the player
    const N = this.quality === 'low' ? 250 : 600;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 80; pos[i * 3 + 1] = Math.random() * 14; pos[i * 3 + 2] = (Math.random() - 0.5) * 80; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ map: TX.softDot('230,190,140'), size: 0.35, transparent: true, opacity: 0.55, depthWrite: false }));
    this.dust.frustumCulled = false; this.scene.add(this.dust);
    // chimney smoke
    const SN = 60 * 3; const sp = new Float32Array(SN * 3); this.smokeData = [];
    for (let i = 0; i < SN; i++) { this.smokeData.push({ c: i % 3, t: Math.random() }); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.smokeMat = new THREE.PointsMaterial({ map: TX.softDot('120,110,100'), size: 9, transparent: true, opacity: 0.4, depthWrite: false, color: '#9a9088' });
    this.smoke = new THREE.Points(sg, this.smokeMat); this.smoke.frustumCulled = false; this.root.add(this.smoke);
    this.smokeRate = 1;
    // water spray (leak) + delivery drops
    const WN = 200; const wp = new Float32Array(WN * 3); this.sprayData = [];
    for (let i = 0; i < WN; i++) this.sprayData.push({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), life: 0 });
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
    this.spray = new THREE.Points(wg, new THREE.PointsMaterial({ map: TX.softDot('140,200,255'), size: 0.16, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.spray.frustumCulled = false; this.scene.add(this.spray);
    this.sprayEmitters = [];
  }
  emitWater(pos, dir, rate, spread = 0.6, dur = 9999) { const e = { pos: pos.clone(), dir: dir.clone(), rate, spread, until: performance.now() / 1000 + dur, acc: 0 }; this.sprayEmitters.push(e); return e; }
  stopEmitter(e) { const i = this.sprayEmitters.indexOf(e); if (i >= 0) this.sprayEmitters.splice(i, 1); }

  update(t, dt, playerPos) {
    for (const f of this.anim) f(t, dt);
    // dust follows player
    const p = this.dust.geometry.attributes.position; const a = p.array;
    for (let i = 0; i < a.length; i += 3) {
      a[i] += dt * 2.2; a[i + 1] += Math.sin(t + i) * dt * 0.2; a[i + 2] += dt * 0.6;
      if (a[i] - playerPos.x > 40) a[i] -= 80; if (a[i] - playerPos.x < -40) a[i] += 80;
      if (a[i + 2] - playerPos.z > 40) a[i + 2] -= 80; if (a[i + 2] - playerPos.z < -40) a[i + 2] += 80;
    }
    p.needsUpdate = true; this.dust.visible = !this.inside;
    // smoke
    const sp = this.smoke.geometry.attributes.position;
    this.smokeData.forEach((s, i) => {
      s.t += dt * 0.08 * (0.5 + this.smokeRate);
      if (s.t > 1) s.t -= 1;
      const c = this.chimneys[s.c]; const visible = Math.random() < 2 && (i / this.smokeData.length) < this.smokeRate;
      if (!visible) { sp.setXYZ(i, 0, -999, 0); return; }
      sp.setXYZ(i, c.x + s.t * 30 + Math.sin(s.t * 6 + i) * 2, c.y + s.t * 22, c.z + s.t * 8);
    });
    sp.needsUpdate = true;
    // water spray
    const now = performance.now() / 1000;
    this.sprayEmitters = this.sprayEmitters.filter(e => e.until > now);
    for (const e of this.sprayEmitters) {
      e.acc += e.rate * dt;
      while (e.acc > 1) { e.acc--; const d = this.sprayData.find(q => q.life <= 0); if (!d) break; d.p.copy(e.pos); d.v.copy(e.dir).add(new THREE.Vector3((Math.random() - 0.5) * e.spread, (Math.random() - 0.5) * e.spread, (Math.random() - 0.5) * e.spread)); d.life = 1.5; }
    }
    const wp = this.spray.geometry.attributes.position;
    this.sprayData.forEach((d, i) => { if (d.life > 0) { d.life -= dt; d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < 0.05) d.life = 0; } wp.setXYZ(i, d.p.x, d.life > 0 ? d.p.y : -99, d.p.z); });
    wp.needsUpdate = true;
  }

  setInterior(inside, zone = 'hq') {
    this.inside = inside; this.inFacility = inside && zone === 'facility';
    const hq = inside && zone === 'hq'; this.inHQ = hq;
    this.inLights.forEach(l => { if (l !== this.redAlarm) l.intensity = hq ? l.userData.base : 0; });
    (this.facLights || []).forEach(l => { l.intensity = this.inFacility ? l.userData.base : 0; });
  }
}

export function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function grateTexture(rx, ry) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#1a1e22'; x.fillRect(0, 0, S, S);
  x.fillStyle = '#3c434a'; for (let i = 0; i < S; i += 16) { x.fillRect(i, 0, 5, S); x.fillRect(0, i, S, 5); }
  x.fillStyle = '#0b0d0f'; for (let i = 0; i < S; i += 16) for (let j = 0; j < S; j += 16) x.fillRect(i + 6, j + 6, 9, 9);
  x.strokeStyle = '#555d64'; x.lineWidth = 4; x.strokeRect(2, 2, S - 4, S - 4);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function hazardTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#1a1a1a'; x.fillRect(0, 0, 128, 256); x.fillStyle = '#e0a800';
  for (let i = -256; i < 256; i += 40) { x.beginPath(); x.moveTo(0, i); x.lineTo(128, i + 128); x.lineTo(128, i + 148); x.lineTo(0, i + 20); x.fill(); }
  x.fillStyle = '#111'; x.fillRect(18, 18, 92, 220);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function lightPanelTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#cfd6dc'; x.fillRect(0, 0, S, S);
  const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(0,0,0,.05)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.strokeStyle = '#b4bdc5'; x.lineWidth = 3;
  x.strokeRect(6, 6, S - 12, S * 0.62); x.strokeRect(6, S * 0.66, S - 12, S * 0.32);
  x.beginPath(); x.moveTo(6, S * 0.4); x.lineTo(40, S * 0.4 - 34); x.stroke();
  x.fillStyle = '#c4ccd3'; for (const [a, b] of [[20, 20], [S - 26, 20], [20, S - 26], [S - 26, S - 26]]) { x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 1.4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function lightFloorTexture(rx, ry) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#b9c0c6'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.03})`; x.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
  x.strokeStyle = '#a7afb6'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, S - 3, S - 3);
  x.strokeStyle = '#b8bfc5'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(S / 2, 0); x.lineTo(S / 2, S); x.moveTo(0, S / 2); x.lineTo(S, S / 2); x.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function ceilingTexture(rx, ry) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#e6eaee'; x.fillRect(0, 0, S, S); x.strokeStyle = '#c2c9cf'; x.lineWidth = 4; x.strokeRect(2, 2, S - 4, S - 4);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function skylineTexture() {
  const Wd = 1024, Ht = 512, c = document.createElement('canvas'); c.width = Wd; c.height = Ht; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, Ht); g.addColorStop(0, '#0d1c3a'); g.addColorStop(0.55, '#2a3f6a'); g.addColorStop(0.8, '#c06a3a'); g.addColorStop(1, '#3a2a28'); x.fillStyle = g; x.fillRect(0, 0, Wd, Ht);
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.6})`; x.fillRect(Math.random() * Wd, Math.random() * Ht * 0.45, 2, 2); }
  let R = 7; const rnd = () => ((R = (R * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (const [layer, col, hmax] of [[0, '#2c3a55', 260], [1, '#1c2740', 200]]) {
    let px = -20; while (px < Wd) { const w = 30 + rnd() * 70, h = 60 + rnd() * hmax; x.fillStyle = col; x.fillRect(px, Ht - h, w, h);
      if (layer) { x.fillStyle = 'rgba(255,200,120,.55)'; for (let wy = Ht - h + 10; wy < Ht - 10; wy += 14) for (let wx = px + 6; wx < px + w - 6; wx += 12) if (rnd() < 0.18) x.fillRect(wx, wy, 5, 7); }
      px += w + rnd() * 12; }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function hazardFrameTexture() {
  const c = document.createElement('canvas'); c.width = 360; c.height = 410; const x = c.getContext('2d');
  x.fillStyle = '#f2c230'; x.fillRect(0, 0, 360, 410); x.fillStyle = '#1a1a1a';
  for (let i = -410; i < 410; i += 40) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 20, 0); x.lineTo(i + 430, 410); x.lineTo(i + 410, 410); x.fill(); }
  x.clearRect(30, 30, 300, 380);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
