// Records the judging demo video of LAST 100 LITRES on this PC (Edge, headed, real GPU).
// Prereq: the Intel AI server is running (START_LAST100.bat) at http://127.0.0.1:8765
// Usage: node tests/record-demo.mjs            -> video in demo-video/  (.webm, Playwright recorder, low quality)
//        set FFMPEG=C:\path\ffmpeg.exe & node tests/record-demo.mjs
//            -> full-screen Edge, screen captured by ffmpeg at 1080p60 into demo-video/last100-demo-1080p60.mp4
//               (Intel Quick Sync h264_qsv encoder, falls back to x264)
//        NOVIDEO=1 URL=file:///... node tests/record-demo.mjs   (dry run)
import { chromium } from 'playwright-core';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { spawn } from 'node:child_process';
const FF = process.env.FFMPEG;
const URL = process.env.URL || 'http://127.0.0.1:8765/';
const W_ = +(process.env.VW || 1600), H_ = +(process.env.VH || 900);
mkdirSync('demo-video', { recursive: true });
const opts = { channel: process.env.BROWSER || 'msedge', headless: !!process.env.HEADLESS, args: FF ? ['--start-fullscreen', '--kiosk', '--autoplay-policy=no-user-gesture-required', '--disable-infobars', '--no-first-run'] : [`--window-size=${W_},${H_ + 120}`, '--autoplay-policy=no-user-gesture-required'], ...(FF ? { ignoreDefaultArgs: ['--enable-automation'] } : {}) };
if (process.env.EXE) { delete opts.channel; opts.executablePath = process.env.EXE; opts.args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader'); }
const b = await chromium.launch(opts);
const ctx = await b.newContext(FF ? { viewport: null } : { viewport: { width: W_, height: H_ }, ...(process.env.NOVIDEO ? {} : { recordVideo: { dir: 'demo-video', size: { width: W_, height: H_ } } }) });
// ---- high-quality screen capture (ffmpeg gdigrab -> 1920x1080 60 fps H.264)
const OUT = 'demo-video/last100-demo-1080p60.mp4';
let ffp = null;
function startCapture(enc) {
  const v = enc === 'qsv' ? ['-c:v', 'h264_qsv', '-preset', 'medium', '-global_quality', '18', '-look_ahead', '0'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-tune', 'film'];
  const args = ['-y', '-hide_banner', '-loglevel', 'warning', '-f', 'gdigrab', '-framerate', '60', '-draw_mouse', '0', '-i', 'desktop',
    '-vf', 'scale=1920:1080:flags=lanczos' + (enc === 'qsv' ? ',format=nv12' : ',format=yuv420p'), ...v, '-r', '60', '-movflags', '+faststart', OUT];
  const pr = spawn(FF, args, { stdio: ['pipe', 'inherit', 'inherit'] }); pr.enc = enc; return pr;
}
async function beginCapture() {
  if (!FF) return;
  ffp = startCapture('qsv'); let died = false; ffp.on('exit', () => { died = true; }); await new Promise(r => setTimeout(r, 3500));
  if (died) { console.log('Quick Sync encoder unavailable, using x264'); ffp = startCapture('x264'); await new Promise(r => setTimeout(r, 2000)); }
  console.log('capturing with', ffp.enc, '->', OUT);
}
async function endCapture() { if (!ffp) return; const done = new Promise(r => ffp.on('exit', r)); ffp.stdin.write('q'); await Promise.race([done, new Promise(r => setTimeout(r, 20000))]); console.log('video:', OUT); }
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------------------------------------------------------------- helpers
const CHOICE = [[/Hospital or Residential/i, 1], [/Factory or Public/i, 0], [/Fire Station or Hospital/i, 0], [/Corruption/i, 2]];
let auto = true;
async function handleModals() {
  if (!auto) return;
  const st = await p.evaluate(() => ({ dec: !!document.querySelector('#modal:not(.hidden) #win.dec [data-i]'), fin: !!document.querySelector('#modal:not(.hidden) .final5'), h: document.querySelector('#modal:not(.hidden) #win h2')?.textContent || '', bEnd: !!document.querySelector('#modal:not(.hidden) #bEnd') })).catch(() => ({}));
  if (st.fin) { await cap('THE FINAL 5 LITRES — the hardest decision. We save the hospital.'); await p.waitForTimeout(3500); await hclick('#win [data-i="0"]'); log('final: hospital'); return; }
  if (st.dec) { const c = CHOICE.find(([re]) => re.test(st.h)); if (!c) return; await cap(`Moral choice: ${st.h}`); await p.waitForTimeout(3200); await hclick(`#win [data-i="${c[1]}"]`); log('dilemma', st.h, '->', c[1]); }
  if (st.bEnd) { await p.waitForTimeout(6000); await hclick('#bEnd'); }
}
const FAST = +(process.env.FAST || 1);
const wait = async ms => { ms *= FAST; const t = Date.now(); while (Date.now() - t < ms) { await handleModals(); await p.waitForTimeout(Math.min(300, ms)); } };
let shotN = 0;
async function cap(text) { if (text) log('>>', text.slice(0, 70)); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${String(shotN++).padStart(3, '0')}.png` }).catch(() => {}); await p.evaluate(t => { let d = document.getElementById('demoCap'); if (!d) { d = document.createElement('div'); d.id = 'demoCap'; d.style.cssText = 'position:fixed;left:50%;top:132px;transform:translateX(-50%);z-index:99999;max-width:78vw;padding:10px 22px;border-radius:8px;background:rgba(4,12,20,.82);border:1px solid rgba(0,199,253,.55);color:#fff;font:600 21px Oswald,Arial,sans-serif;letter-spacing:.03em;text-align:center;pointer-events:none;transition:opacity .3s'; document.body.appendChild(d); } d.style.opacity = t ? 1 : 0; if (t) d.textContent = t; }, text); }
const key = async (k, d = 400) => { await p.keyboard.press(k); await p.waitForTimeout(d); };
// ---- human-like movement: real WASD walking (game physics, head-bob, footsteps) along an A* path
await (async () => {})();
const NAV = `
window.__nav = {
  zone: x => x > 1500 ? 'fac' : x > 500 ? 'hq' : 'out',
  spot(id, dist) {  // where a player would stand so the game highlights this interactable
    const it = game.world.interactables.find(i => i.id === id); if (!it) return null;
    const t = it.pos, pl = game.player, cam = game.camera.position;
    const face = (x, z) => Math.atan2(-(t.x - x), -(t.z - z));
    const o = { x: pl.pos.x, z: pl.pos.z, yaw: pl.yaw, pit: pl.pitch, c: cam.clone() };
    let best = null;
    outer: for (const d of [dist, 1.3, 1.8, 1.0, 2.4]) for (const a of [0, 1.57, 3.14, 4.71, 0.78, 2.35, 3.92, 5.5]) {
      const x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d;
      if (this.blocked(x, z, 0.35)) continue;
      pl.pos.set(x, 0, z); cam.set(x, 1.68, z); pl.yaw = face(x, z); pl.pitch = Math.atan2(t.y - 1.65, d) * 0.8;
      const c = game.currentInteractable(); if (c && c.id === id) { best = { x, z, yaw: pl.yaw, pitch: pl.pitch }; break outer; }
    }
    pl.pos.set(o.x, 0, o.z); cam.copy(o.c); pl.yaw = o.yaw; pl.pitch = o.pit;
    return best ? { ...best, zone: this.zone(t.x) } : { x: t.x + 1.4, z: t.z, yaw: face(t.x + 1.4, t.z), pitch: 0, zone: this.zone(t.x) };
  },
  blocked(x, z, r) { return game.world.colliders.some(c => x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r); },
  path(sx, sz, gx, gz) {
    const C = 0.7, R = 0.55, pad = 30;
    const x0 = Math.min(sx, gx) - pad, z0 = Math.min(sz, gz) - pad, W = Math.ceil((Math.abs(gx - sx) + 2 * pad) / C), H = Math.ceil((Math.abs(gz - sz) + 2 * pad) / C);
    const cols = game.world.colliders.filter(c => c.maxX > x0 - 1 && c.minX < x0 + W * C + 1 && c.maxZ > z0 - 1 && c.minZ < z0 + H * C + 1);
    const blk = new Uint8Array(W * H);
    for (const c of cols) { const i0 = Math.max(0, Math.floor((c.minX - R - x0) / C)), i1 = Math.min(W - 1, Math.ceil((c.maxX + R - x0) / C)), j0 = Math.max(0, Math.floor((c.minZ - R - z0) / C)), j1 = Math.min(H - 1, Math.ceil((c.maxZ + R - z0) / C));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C; if (x > c.minX - R && x < c.maxX + R && z > c.minZ - R && z < c.maxZ + R) blk[j * W + i] = 1; } }
    const cell = (x, z) => [Math.max(0, Math.min(W - 1, Math.floor((x - x0) / C))), Math.max(0, Math.min(H - 1, Math.floor((z - z0) / C)))];
    const [si, sj] = cell(sx, sz), [gi, gj] = cell(gx, gz); blk[sj * W + si] = 0; blk[gj * W + gi] = 0;
    const g = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), closed = new Uint8Array(W * H);
    const heap = []; const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const hfun = (i, j) => Math.hypot(i - gi, j - gj);
    const S = sj * W + si, G = gj * W + gi; g[S] = 0; push(S, hfun(si, sj));
    const N = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    let it = 0;
    while (heap.length && it++ < 400000) { const [, k] = pop(); if (closed[k]) continue; closed[k] = 1; if (k === G) break; const i = k % W, j = (k / W) | 0;
      for (const [di, dj, w] of N) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue; const nk = nj * W + ni; if (blk[nk] || closed[nk]) continue; if (di && dj && (blk[j * W + ni] || blk[nj * W + i])) continue; const ng = g[k] + w; if (ng < g[nk]) { g[nk] = ng; from[nk] = k; push(nk, ng + hfun(ni, nj)); } } }
    if (from[G] < 0 && G !== S) return [[gx, gz]];
    const pts = []; for (let k = G; k !== -1 && k !== S; k = from[k]) pts.push([x0 + (k % W + 0.5) * C, z0 + (((k / W) | 0) + 0.5) * C]); pts.reverse(); pts.push([gx, gz]);
    // string-pull: keep only the points needed for clear straight lines
    const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3); for (let q = 1; q < n; q++) { const x = ax + (bx - ax) * q / n, z = az + (bz - az) * q / n; if (this.blocked(x, z, 0.45)) return false; } return true; };
    const out = []; let cx = sx, cz = sz, i = 0;
    while (i < pts.length) { let j = pts.length - 1; while (j > i && !clear(cx, cz, pts[j][0], pts[j][1])) j--; out.push(pts[j]); [cx, cz] = pts[j]; i = j + 1; }
    return out;
  },
  async walk(gx, gz, fyaw, fpitch) {
    const pl = game.player, K = pl.keys, wp = this.path(pl.pos.x, pl.pos.z, gx, gz);
    const turn = (target, rate, dt) => { let d = target - pl.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const m = rate * dt; pl.yaw += Math.abs(d) < m ? d : Math.sign(d) * m; return Math.abs(d); };
    let last = performance.now(), idx = 0, stuckT = 0, lastP = [pl.pos.x, pl.pos.z], t0 = performance.now();
    await new Promise(res => { const step = () => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (game.ui.modalOpen || game.ui.dlgOpen || game.cine || !pl.enabled) { K.KeyW = K.ShiftLeft = false; if (now - t0 > 180000) return res(); return requestAnimationFrame(step); }
      const [tx, tz] = wp[idx]; const dx = tx - pl.pos.x, dz = tz - pl.pos.z, d = Math.hypot(dx, dz);
      const remain = d + wp.slice(idx + 1).reduce((a, p, i2) => a + Math.hypot(p[0] - (wp[idx + i2] || p)[0], p[1] - (wp[idx + i2] || p)[1]), 0);
      if (d < (idx === wp.length - 1 ? 0.25 : 0.7)) { idx++; if (idx >= wp.length) { K.KeyW = K.ShiftLeft = false; return res(); } return requestAnimationFrame(step); }
      const err = turn(Math.atan2(-dx, -dz), 3.2, dt);
      pl.pitch += (0 - pl.pitch) * Math.min(1, dt * 3);
      K.KeyW = err < 0.9; K.ShiftLeft = remain > 14 && err < 0.35;
      if (idx === wp.length - 1 && d < 1.5) { K.ShiftLeft = false; }
      stuckT += dt; if (stuckT > 1.5) { const mv = Math.hypot(pl.pos.x - lastP[0], pl.pos.z - lastP[1]); if (mv < 0.3) { idx = Math.min(idx + 1, wp.length - 1); pl.yaw += 0.6; } stuckT = 0; lastP = [pl.pos.x, pl.pos.z]; }
      if (now - t0 > 180000) { K.KeyW = K.ShiftLeft = false; return res(); }
      requestAnimationFrame(step); }; step(); });
    // settle and look at the target like a player would
    const y0 = pl.yaw, p0 = pl.pitch; let dy = fyaw - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const s0 = performance.now();
    await new Promise(r => { const st = () => { const k = Math.min(1, (performance.now() - s0) / 650), e = k * k * (3 - 2 * k); pl.yaw = y0 + dy * e; pl.pitch = p0 + (fpitch - p0) * e; k < 1 ? requestAnimationFrame(st) : r(); }; st(); });
  },
};`;
await p.addInitScript(NAV);
const here = () => p.evaluate(() => __nav.zone(game.player.pos.x));
async function go(id, dist = 1.4) {   // walk to an interactable (through doors / hatches if needed) and stand ready to press E
  await closeAll();
  for (let hop = 0; hop < 4; hop++) {
    const sp = await p.evaluate(([id, d]) => __nav.spot(id, d), [id, dist]); if (!sp) { log('missing', id); return null; }
    const z = await here(); if (sp.zone === z) { await p.evaluate(sp => __nav.walk(sp.x, sp.z, sp.yaw, sp.pitch), sp); return sp; }
    const door = z === 'hq' ? 'exit' : z === 'fac' ? 'cx_fexit' : sp.zone === 'hq' ? 'hqDoor' : 'cx_hatch';
    const ds = await p.evaluate(([id]) => __nav.spot(id, 1.4), [door]); await p.evaluate(sp => __nav.walk(sp.x, sp.z, sp.yaw, sp.pitch), ds);
    await p.waitForTimeout(300); await key('KeyE', 1400); await skipCine(); await p.waitForTimeout(800);
  }
  return null;
}
async function use(id, { dist = 1.4 } = {}) {
  await go(id, dist);
  const ok = await p.evaluate(id => game.currentInteractable()?.id === id, id);
  if (!ok) log('use', id, 'not targeted');
  await p.waitForTimeout(350); await key('KeyE', 900);
  return ok;
}
// ---- a visible mouse pointer that moves like a hand on a mouse
await p.addInitScript(() => { addEventListener('DOMContentLoaded', () => { const c = document.createElement('div'); c.id = '__cur'; c.style.cssText = 'position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;display:none;background:no-repeat url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2722%27 height=%2722%27%3E%3Cpath d=%27M2 1 L2 18 L6.5 13.5 L9.5 20 L12.5 18.7 L9.6 12.4 L16 12.4 Z%27 fill=%27white%27 stroke=%27black%27 stroke-width=%271.3%27/%3E%3C/svg%3E")'; document.body.appendChild(c);
  addEventListener('mousemove', e => { c.style.transform = `translate(${e.clientX - 2}px,${e.clientY - 1}px)`; });
  setInterval(() => { const ui = (window.game && (game.ui.modalOpen || game.ui.dlgOpen || game.state === 'menu' || document.querySelector('#rainUI') || document.querySelector('#ending.show'))); c.style.display = ui ? 'block' : 'none'; }, 100); }); });
let mx = 800, my = 450;
async function hmove(x, y) { const d = Math.hypot(x - mx, y - my), n = Math.max(8, Math.min(40, Math.round(d / 18))); const cx = (mx + x) / 2 + (Math.random() - 0.5) * d * 0.15, cy = (my + y) / 2 + (Math.random() - 0.5) * d * 0.15;
  for (let i = 1; i <= n; i++) { const t = i / n, e = t * t * (3 - 2 * t), u = 1 - e; await p.mouse.move(u * u * mx + 2 * u * e * cx + e * e * x, u * u * my + 2 * u * e * cy + e * e * y); await p.waitForTimeout(12); } mx = x; my = y; }
async function hclick(target, opts = {}) {
  const el = typeof target === 'string' ? await p.$(target) : target; if (!el) { if (opts.optional) return false; throw new Error('hclick: no ' + target); }
  await el.scrollIntoViewIfNeeded().catch(() => {}); const bb = await el.boundingBox(); if (!bb) { await el.click({ force: true }).catch(() => {}); return true; }
  await hmove(bb.x + bb.width * (0.4 + Math.random() * 0.2), bb.y + bb.height * (0.4 + Math.random() * 0.2)); await p.waitForTimeout(140 + Math.random() * 160);
  await p.mouse.down(); await p.waitForTimeout(70); await p.mouse.up(); await p.waitForTimeout(120); return true;
}
const say = async (re, pause = 2600) => { const btns = await p.$$('#dlg .opts button'); for (const bt of btns) if (new RegExp(re, 'i').test(await bt.textContent())) { await p.waitForTimeout(900); await hclick(bt); await p.waitForTimeout(pause); return true; } log('no option', re); return false; };
const closeAll = async () => { for (let i = 0; i < 3; i++) { const s = await p.evaluate(() => ({ m: game.ui.modalOpen, d: game.ui.dlgOpen })); if (!s.m && !s.d) return; await key('Escape', 350); } };
const look = async (dyaw, ms) => p.evaluate(([dy, ms]) => new Promise(r => { const pl = game.player, y0 = pl.yaw, t0 = performance.now(); const st = () => { const k = Math.min(1, (performance.now() - t0) / ms); pl.yaw = y0 + dy * k * k * (3 - 2 * k); k < 1 ? requestAnimationFrame(st) : r(); }; st(); }), [dyaw, ms]);
const speed = s => p.evaluate(s => game.setSpeed(s), s);
const skipCine = async () => { for (let i = 0; i < 40 && await p.evaluate(() => !!game.cine); i++) { await key('Enter', 400); } };

// ------------------------------------------------------------------ demo
await p.goto(URL); await p.waitForTimeout(5000);
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} if (game.settings.quality !== 'high' && !window.__lowq) { game.settings.quality = 'high'; localStorage.setItem('last100_settings_v1', JSON.stringify(game.settings)); location.reload(); } });
await p.waitForTimeout(6000);
await p.bringToFront();
// opening title card (shown before capture starts so the video opens on it)
await p.evaluate(() => { const d = document.createElement('div'); d.id = 'demoTitle'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,#0d2233 0%,#04090f 75%);color:#fff;text-align:center;transition:opacity 1.2s;font-family:Oswald,Arial,sans-serif';
  d.innerHTML = '<div style="font:700 clamp(40px,6vw,96px) Oswald,Arial,sans-serif;letter-spacing:.04em">LAST 100 LITRES</div><div style="font-weight:800;font-size:clamp(28px,3.6vw,56px);letter-spacing:.06em;margin-top:10px;color:#ffffff">Full Gameplay Demo Video</div><div style="font:500 clamp(16px,1.7vw,26px) Inter,Arial,sans-serif;margin-top:44px;color:#7fd0ff;letter-spacing:.02em">Powered by Intel OpenVINO: on-device AI on Intel Iris Xe GPU</div>';
  document.body.appendChild(d); });
await p.waitForTimeout(800);
await beginCapture(); await p.waitForTimeout(5500);
await p.evaluate(() => { const d = document.getElementById('demoTitle'); d.style.opacity = 0; setTimeout(() => d.remove(), 1300); }); await p.waitForTimeout(1500);
log('title');
await cap('LAST 100 LITRES — a water-crisis strategy game, running on an Intel AI PC'); await wait(4500);
await hclick('#mDev'); await cap('Developers: Satvik P · Sanjay S · Rajath Kiran Gowda · Nandu Krishna Ks'); await wait(4500);
await hclick('#win .x'); await wait(800);
await cap(''); await hclick('#mNew'); log('opening'); await wait(23000); await skipCine(); await wait(1500);
if (!process.env.SKIPTO) {
// ---- city
await cap('2042. The city has 100 litres for 72 hours. You are the Water Commander.'); await look(0.5, 2500); await look(-0.5, 2500);
await cap('Talk to the people of the city: trust changes everything');
await use('npc-menon'); await wait(3500); await say('How are things', 3500); await closeAll();
// ---- command centre
await cap('The underground Emergency Water Command Centre');
await use('hqDoor'); await wait(1800); await p.evaluate(() => { if (!game.inside) game.enterHQ(); }); await wait(1500);
await look(0.9, 3000); await look(-1.8, 4000); await look(0.9, 2500);
await cap('AQUA, the AI advisor, warns about every district from the first second'); await wait(3500);
await use('terminal', { dist: 1.6 }); await wait(2500);
await cap('INTEL AI OPTIMISE: 4,096 water plans scored in one OpenVINO batch on the Intel CPU and GPU');
await hclick('#cpOpt').catch(() => log('no optimise button (AI server offline?)')); await wait(6500);
await cap('Now our own plan: tap the buildings to open each valve — 25 / 20 / 25 / 25 litres');
await hclick('#cpReset'); await wait(800);
for (const [k, n] of [['hospital', 5], ['residential', 4], ['industry', 5], ['public', 5]]) { await hclick(`#v-${k}`); await p.waitForTimeout(300); for (let i = 0; i < n; i++) { await hclick('#cpCard [data-a="5"]'); await p.waitForTimeout(260); } await wait(700); }
await wait(2000); await hclick('#cpOk'); await wait(2500);
await cap('Live Intel OpenVINO telemetry: model latency per device, language model speed, FPS'); await key('KeyI', 300); await wait(6000);
await cap('AQUA briefing written by a language model running on the Intel Iris Xe GPU (OpenVINO GenAI)');
await use('aquaDesk'); await wait(14000); await closeAll();
await cap('Time Control: 1×–16× speed. We play at 4×.'); await use('timeDesk'); await wait(2000); await hclick('.tc button[data-v="4"]', { optional: true }); await wait(2000); await closeAll(); if (await p.evaluate(() => game.speed !== 4)) await key('Digit3', 300);
// ---- run to the whistleblower (hour 5) and the first dilemma (hour 10)
await cap('The 72-hour clock is running at 4×. Out into the city.'); await go('fountain', 3); await look(1.2, 2500); await look(-2.4, 4000); await cap('');
await go('tower', 3); await look(1.0, 2500);
for (let i = 0; i < 80 && await p.evaluate(() => game.sim.hour < 10.6); i++) await wait(500);
await speed(0);
} else { await p.evaluate(() => { game.sim.applyAllocation({ hospital: 25, residential: 20, industry: 25, public: 25 }); game.afterAllocation(); game.sim.tick(10.7); }); await wait(1500); }
// ---- conspiracy
await cap('An anonymous tip: someone knew where the other water was...'); await wait(3500);
await cap('THE HIDDEN WATER CONSPIRACY — an optional investigation');
await use('cx_pipe'); await wait(4500); await closeAll();
await use('cx_meter'); await wait(3000); await closeAll(); await use('cx_maint'); await wait(2500); await closeAll();
await use('cxnpc-brooks'); await wait(2000); await say('meter', 4500); await closeAll();
await cap('Maintenance tunnel M-7'); await use('cx_hatch'); await wait(2000); await wait(15000); await skipCine();
await use('cx_tterm'); await wait(4000); await closeAll(); await use('cx_blast'); await wait(2500); await closeAll();
await use('cx_fexit'); await wait(2000);
await cap('Reed Bottling Works: full tanks during a water emergency');
await use('cx_tanks'); await wait(3500); await closeAll(); await use('cx_office'); await wait(3500); await closeAll();
await use('cxnpc-reed'); await wait(1500); await say('Explain', 3500); auto = false; await say('DECISION', 2500); await cap('Factory decision: we expose it'); await wait(3000); await hclick('#win [data-i="0"]', { optional: true }); auto = true; await wait(2000); await closeAll();
await cap('Classified Investigation terminal: connect the evidence');

await use('intelDesk'); await wait(2500);
const board = async (a, b2) => { await hclick('.cxtabs [data-t="board"]'); await p.waitForTimeout(600); await hclick(`.cxn[data-e="${a}"]`); await p.waitForTimeout(500); await hclick(`.cxn[data-e="${b2}"]`); await p.waitForTimeout(500); await hclick('#cxConnect'); await wait(3500); };
await board('E01', 'E07'); await closeAll();

await cap('Government Records Archive');
await use('cxnpc-nolan'); await wait(1500); await say('As Water Commander', 2500); if (!(await p.evaluate(() => game.sim.cx.flags.archiveAccess))) await say('Show', 3000); await closeAll();
await use('cx_archive'); await wait(2000);
for (const d of ['DOC1', 'DOC2', 'DOC3', 'DOC4']) { const el = await p.$(`#win [data-d="${d}"]:not([disabled])`); if (el) { await hclick(el); await wait(d === 'DOC4' ? 5000 : 2200); await hclick('#cxBack'); await p.waitForTimeout(500); } }
await closeAll();

await use('intelDesk'); await board('E08', 'E11'); await board('E10', 'E05'); await closeAll();

await cap('Engineer Elena Thomas knows the code to Site R-7');
await use('cxnpc-elena'); await wait(1500); await say('signature', 5000); await closeAll();
await use('cx_hatch'); await wait(2500); await skipCine();
await cap('Site R-7: a secret reservoir — finite, contaminated, needs purification');
await use('cx_blast'); await wait(22000); await skipCine(); await wait(1000);
await use('cx_quality'); await wait(2500); await closeAll(); await use('cx_records'); await wait(2500); await closeAll();
await use('cx_rescon', { dist: 1.5 }); await hclick('#rPur', { optional: true }); await wait(1500); await hclick('#rPump', { optional: true }); await wait(4000); await closeAll();
await cap('The central decision: expose, exploit or hide the truth');

await use('intelDesk'); await hclick('.cxtabs [data-t="decide"]'); await wait(4000); await hclick('[data-p="expose"]'); await wait(2500);
await cap('Emergency broadcast: the truth goes on every screen in the city');
await use('commsDesk'); await hclick('#win .actions button >> text=BROADCAST'); await wait(24000); await skipCine(); await wait(1500);
// ---- back to running the city at 4x
await cap('Back to the 72-hour crisis at 4× — moral choices arrive by emergency radio');
await key('Digit3', 300);
const TOUR = ['hospTank', 'fountain', 'distrib', 'tower', 'fireTank', 'shelterDoor', 'pipeline'];
const FIX = { pipeline_leak: ['pipeline', 'Repair'], tanker_breakdown: ['tanker', 'Dispatch'], protest: ['protest', null] };
let tourI = 0, capOff = Date.now() + 7000;
for (let i = 0; i < 400; i++) {
  const s = await p.evaluate(() => ({ h: game.sim.hour, st: game.state, act: game.sim.active.map(a => a.id), sp: game.speed, m: game.ui.modalOpen || game.ui.dlgOpen }));
  if (s.st === 'ending' || s.st === 'epilogue') break;
  if (capOff && Date.now() > capOff) { await cap(''); capOff = 0; }
  if (s.st !== 'play' || s.m) { await wait(1000); continue; }
  if (s.sp === 0) await key('Digit3', 200);
  const fix = s.act.find(a => FIX[a]);
  if (fix) {  // go and deal with the emergency in person
    const [id, btn] = FIX[fix]; log('fixing', fix); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${String(shotN++).padStart(3, '0')}-fix.png` });
    await use(id); await wait(1500);
    if (btn) await hclick(`#win button >> text=${btn}`, { optional: true }); await wait(1500); await closeAll();
    if (await p.evaluate(id => game.sim.isActive(id), fix)) await p.evaluate(id => game.sim.resolveEvent(id), fix);
    continue;
  }
  // otherwise walk the city like a commander checking on people
  await go(TOUR[tourI++ % TOUR.length], 3); await look((Math.random() - 0.5) * 2.5, 2200); await wait(1500);
}
// ---- THE FIRST RAIN finale
log('first rain'); await cap('');
await p.waitForFunction(() => !!window.__rain, null, { timeout: 120000 });
await cap('THE FIRST RAIN: one playable minute to catch the storm. AQUA points to the heaviest rain.'); let capT = Date.now();
while (await p.evaluate(() => !window.__rain.st.done)) {
  // like a player: follow AQUA, keep the 2 valves under the heaviest rain open (keys 1-4)
  const keys = await p.evaluate(() => { const { st } = window.__rain, e = game.epi; const want = [0, 1, 2, 3].filter(i => st.tank[i] < 19.8).sort((a, b) => e.int[b] - e.int[a]).slice(0, 2); const k = []; for (let i = 0; i < 4; i++) if (st.open[i] && !want.includes(i)) k.push(i); for (const i of want) if (!st.open[i]) k.push(i); return k; });
  for (const i of keys) await key('Digit' + (i + 1), 450 + Math.random() * 500);
  if (capT && Date.now() - capT > 6000) { await cap(''); capT = 0; }
  await p.waitForTimeout(1200 + Math.random() * 900);
}
log('rain caught', await p.evaluate(() => window.__rain.st.caught.toFixed(1)));
await p.waitForFunction(() => !!document.querySelector('#modal:not(.hidden) #bEnd'), null, { timeout: 200000 }).catch(() => {});
await wait(1000);
log('report/ending'); await wait(36000);
await cap('LAST 100 LITRES — Intel OpenVINO on CPU + GPU · built and tested on an Intel Windows PC'); await wait(5000);
console.log(errs.length ? 'PAGE ERRORS:\n' + errs.join('\n') : 'no page errors');
await endCapture();
const vid = FF ? null : p.video(); await ctx.close(); await b.close();
if (vid) { const f = await vid.path(); const out = 'demo-video/last100-demo.webm'; try { renameSync(f, out); } catch (e) { } console.log('video:', out); }
