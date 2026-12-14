// Records the judging demo video of LAST 100 LITRES on this PC (Edge, headed, real GPU).
// Prereq: the Intel AI server is running (START_LAST100.bat) at http://127.0.0.1:8765
// Usage: node tests/record-demo.mjs            -> video in demo-video/  (.webm)
//        NOVIDEO=1 URL=file:///... node tests/record-demo.mjs   (dry run)
import { chromium } from 'playwright-core';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
const URL = process.env.URL || 'http://127.0.0.1:8765/';
const W_ = +(process.env.VW || 1600), H_ = +(process.env.VH || 900);
mkdirSync('demo-video', { recursive: true });
const opts = { channel: process.env.BROWSER || 'msedge', headless: !!process.env.HEADLESS, args: [`--window-size=${W_},${H_ + 120}`, '--autoplay-policy=no-user-gesture-required'] };
if (process.env.EXE) { delete opts.channel; opts.executablePath = process.env.EXE; opts.args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader'); }
const b = await chromium.launch(opts);
const ctx = await b.newContext({ viewport: { width: W_, height: H_ }, ...(process.env.NOVIDEO ? {} : { recordVideo: { dir: 'demo-video', size: { width: W_, height: H_ } } }) });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------------------------------------------------------------- helpers
const CHOICE = [[/Hospital or Residential/i, 1], [/Factory or Public/i, 0], [/Fire Station or Hospital/i, 0], [/Corruption/i, 2]];
let auto = true;
async function handleModals() {
  if (!auto) return;
  const st = await p.evaluate(() => ({ dec: !!document.querySelector('#modal:not(.hidden) #win.dec [data-i]'), fin: !!document.querySelector('#modal:not(.hidden) .final5'), h: document.querySelector('#modal:not(.hidden) #win h2')?.textContent || '', bEnd: !!document.querySelector('#modal:not(.hidden) #bEnd') })).catch(() => ({}));
  if (st.fin) { await cap('THE FINAL 5 LITRES — the hardest decision. We save the hospital.'); await p.waitForTimeout(3500); await p.evaluate(() => document.querySelector('#win [data-i="0"]').click()); log('final: hospital'); return; }
  if (st.dec) { const c = CHOICE.find(([re]) => re.test(st.h)); if (!c) return; await cap(`Moral choice: ${st.h}`); await p.waitForTimeout(3200); await p.evaluate(i => document.querySelector(`#win [data-i="${i}"]`).click(), c[1]); log('dilemma', st.h, '->', c[1]); }
  if (st.bEnd) { await p.waitForTimeout(6000); await p.evaluate(() => document.getElementById('bEnd').click()); }
}
const FAST = +(process.env.FAST || 1);
const wait = async ms => { ms *= FAST; const t = Date.now(); while (Date.now() - t < ms) { await handleModals(); await p.waitForTimeout(Math.min(300, ms)); } };
async function cap(text) { if (text) log('>>', text.slice(0, 70)); await p.evaluate(t => { let d = document.getElementById('demoCap'); if (!d) { d = document.createElement('div'); d.id = 'demoCap'; d.style.cssText = 'position:fixed;left:50%;top:132px;transform:translateX(-50%);z-index:99999;max-width:78vw;padding:10px 22px;border-radius:8px;background:rgba(4,12,20,.82);border:1px solid rgba(0,199,253,.55);color:#fff;font:600 21px Oswald,Arial,sans-serif;letter-spacing:.03em;text-align:center;pointer-events:none;transition:opacity .3s'; document.body.appendChild(d); } d.style.opacity = t ? 1 : 0; if (t) d.textContent = t; }, text); }
const key = async (k, d = 400) => { await p.keyboard.press(k); await p.waitForTimeout(d); };
const fadeTo = async (x, z, yaw) => { await p.evaluate(([x, z, yaw]) => new Promise(r => { const f = document.getElementById('fade'); f.style.opacity = 1; setTimeout(() => { game.player.pos.set(x, 0, z); game.player.yaw = yaw; game.player.pitch = 0; setTimeout(() => { f.style.opacity = 0; r(); }, 300); }, 650); }), [x, z, yaw]); await p.waitForTimeout(500); };
// walk smoothly to stand 1.4 m from an interactable, face it and press E
async function use(id, { far = true, dist = 1.4 } = {}) {
  const ok = await p.evaluate(async ([id, far, dist]) => {
    const it = game.world.interactables.find(i => i.id === id); if (!it) return 'missing';
    const t = it.pos, pl = game.player;
    const face = (x, z) => Math.atan2(-(t.x - x), -(t.z - z));
    // probe like a player: find a spot where the game itself highlights this interactable
    const ox = pl.pos.x, oz = pl.pos.z, oyaw = pl.yaw, opit = pl.pitch, cam = game.camera.position, oc = cam.clone();
    let ex = null, ez = null, ang = 0;
    for (const d of [dist, 1.3, 1.8, 1.0]) { for (const a of [0, 1.57, 3.14, 4.71, 0.78, 2.35, 3.92, 5.5]) { const x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d; pl.pos.set(x, 0, z); cam.set(x, 1.65, z); pl.yaw = face(x, z); pl.pitch = Math.atan2(t.y - 1.65, d) * 0.8; const c = game.currentInteractable(); if (c && c.id === id) { ex = x; ez = z; ang = a; dist = d; break; } } if (ex !== null) break; }
    pl.pos.set(ox, 0, oz); cam.copy(oc); pl.yaw = oyaw; pl.pitch = opit;
    if (ex === null) { ex = t.x + dist; ez = t.z; }
    const sx = t.x + Math.sin(ang) * (dist + 4), sz = t.z + Math.cos(ang) * (dist + 4);
    const blocked = game.world.colliders.some(c => sx > c.minX - 0.3 && sx < c.maxX + 0.3 && sz > c.minZ - 0.3 && sz < c.maxZ + 0.3);
    const bx = blocked ? ex : sx, bz = blocked ? ez : sz;
    if (far || Math.hypot(pl.pos.x - bx, pl.pos.z - bz) > 12) { const f = document.getElementById('fade'); f.style.opacity = 1; await new Promise(r => setTimeout(r, 650)); pl.pos.set(bx, 0, bz); pl.yaw = face(bx, bz); pl.pitch = 0; await new Promise(r => setTimeout(r, 250)); f.style.opacity = 0; }
    const x0 = pl.pos.x, z0 = pl.pos.z, y0 = pl.yaw, y1 = face(ex, ez), p0 = pl.pitch, p1 = Math.atan2(t.y - 1.65, dist) * 0.8, t0 = performance.now();
    await new Promise(r => { const step = () => { const k = Math.min(1, (performance.now() - t0) / 1600), e = k * k * (3 - 2 * k); pl.pos.x = x0 + (ex - x0) * e; pl.pos.z = z0 + (ez - z0) * e; let dy = y1 - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); pl.yaw = y0 + dy * Math.min(1, k * 1.6); pl.pitch = p0 + (p1 - p0) * e; k < 1 ? requestAnimationFrame(step) : r(); }; step(); });
    pl.yaw = y1; pl.pitch = p1; await new Promise(r => setTimeout(r, 120));
    const c = game.currentInteractable(); return c && c.id === id ? 'ok' : 'not targeted';
  }, [id, far, dist]);
  if (ok !== 'ok') log('use', id, ok);
  await p.waitForTimeout(500);
  await key('KeyE', 900);
  return ok;
}
const say = async (re, pause = 2600) => { const btns = await p.$$('#dlg .opts button'); for (const bt of btns) if (new RegExp(re, 'i').test(await bt.textContent())) { await bt.click(); await p.waitForTimeout(pause); return true; } log('no option', re); return false; };
const closeAll = async () => { for (let i = 0; i < 3; i++) { const s = await p.evaluate(() => ({ m: game.ui.modalOpen, d: game.ui.dlgOpen })); if (!s.m && !s.d) return; await key('Escape', 350); } };
const look = async (dyaw, ms) => p.evaluate(([dy, ms]) => new Promise(r => { const pl = game.player, y0 = pl.yaw, t0 = performance.now(); const st = () => { const k = Math.min(1, (performance.now() - t0) / ms); pl.yaw = y0 + dy * k * k * (3 - 2 * k); k < 1 ? requestAnimationFrame(st) : r(); }; st(); }), [dyaw, ms]);
const speed = s => p.evaluate(s => game.setSpeed(s), s);
const skipCine = async () => { for (let i = 0; i < 40 && await p.evaluate(() => !!game.cine); i++) { await key('Enter', 400); } };

// ------------------------------------------------------------------ demo
await p.goto(URL); await p.waitForTimeout(5000);
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} if (game.settings.quality !== 'high' && !window.__lowq) { game.settings.quality = 'high'; localStorage.setItem('last100_settings_v1', JSON.stringify(game.settings)); location.reload(); } });
await p.waitForTimeout(6000);
log('title');
await cap('LAST 100 LITRES — a water-crisis strategy game, running on an Intel AI PC'); await wait(4500);
await p.click('#mDev'); await cap('Developers: Satvik P · Sanjay S · Rajath Kiran Gowda · Nandu Krishna Ks'); await wait(4500);
await p.click('#win .x'); await wait(800);
await cap(''); await p.click('#mNew'); log('opening'); await wait(23000); await skipCine(); await wait(1500);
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
await use('terminal', { far: false, dist: 1.6 }); await wait(2500);
await cap('INTEL AI OPTIMISE: 4,096 water plans scored in one OpenVINO batch on the Intel CPU and GPU');
await p.click('#cpOpt').catch(() => log('no optimise button (AI server offline?)')); await wait(6500);
await cap('Now our own plan: tap the buildings to open each valve — 25 / 20 / 25 / 25 litres');
await p.click('#cpReset'); await wait(800);
for (const [k, n] of [['hospital', 5], ['residential', 4], ['industry', 5], ['public', 5]]) { await p.click(`#v-${k}`); await p.waitForTimeout(300); for (let i = 0; i < n; i++) { await p.click('#cpCard [data-a="5"]'); await p.waitForTimeout(260); } await wait(700); }
await wait(2000); await p.click('#cpOk'); await wait(2500);
await cap('Live Intel OpenVINO telemetry: model latency per device, language model speed, FPS'); await key('KeyI', 300); await wait(6000);
await cap('AQUA briefing written by a language model running on the Intel Iris Xe GPU (OpenVINO GenAI)');
await use('aquaDesk', { far: false }); await wait(14000); await closeAll();
await cap('Time Control: 1×–16× speed. We play at 4×.'); await use('timeDesk', { far: false }); await wait(2000); await p.click('.tc button[data-v="4"]').catch(() => {}); await wait(2000); await closeAll(); await speed(4);
// ---- run to the whistleblower (hour 5) and the first dilemma (hour 10)
await cap('The 72-hour clock is running at 4×'); await p.evaluate(() => { game.inside = false; game.world.setInterior(false); game.player.teleport(game.world.points.hqDoor.clone().add({ x: 0, y: 0, z: 2, clone() { return this; } }), Math.PI); }).catch(() => {});
await fadeTo(0, 16, Math.PI); await look(Math.PI, 5000);
for (let i = 0; i < 80 && await p.evaluate(() => game.sim.hour < 10.6); i++) await wait(500);
await speed(0);
} else { await p.evaluate(() => { game.sim.applyAllocation({ hospital: 25, residential: 20, industry: 25, public: 25 }); game.afterAllocation(); game.sim.tick(10.7); }); await wait(1500); }
// ---- conspiracy
await cap('An anonymous tip: someone knew where the other water was...'); await wait(3500);
await cap('THE HIDDEN WATER CONSPIRACY — an optional investigation');
await use('cx_pipe'); await wait(4500); await closeAll();
await use('cx_meter', { far: false }); await wait(3000); await closeAll(); await use('cx_maint', { far: false }); await wait(2500); await closeAll();
await use('cxnpc-brooks'); await wait(2000); await say('meter', 4500); await closeAll();
await cap('Maintenance tunnel M-7'); await use('cx_hatch', { far: false }); await wait(2000); await wait(15000); await skipCine();
await use('cx_tterm', { far: false }); await wait(4000); await closeAll(); await use('cx_blast', { far: false }); await wait(2500); await closeAll();
await use('cx_fexit', { far: false }); await wait(2000);
await cap('Reed Bottling Works: full tanks during a water emergency');
await use('cx_tanks'); await wait(3500); await closeAll(); await use('cx_office', { far: false }); await wait(3500); await closeAll();
await use('cxnpc-reed', { far: false }); await wait(1500); await say('Explain', 3500); auto = false; await say('DECISION', 2500); await cap('Factory decision: we expose it'); await wait(3000); await p.evaluate(() => document.querySelector('#win [data-i="0"]')?.click()); auto = true; await wait(2000); await closeAll();
await cap('Classified Investigation terminal: connect the evidence');
await p.evaluate(() => { game.inside = true; game.world.setInterior(true); game.player.teleport(game.world.points.interiorSpawn, 0); }); await wait(800);
await use('intelDesk', { far: false }); await wait(2500);
const board = async (a, b2) => { await p.click('.cxtabs [data-t="board"]'); await p.waitForTimeout(600); await p.click(`.cxn[data-e="${a}"]`, { force: true }); await p.waitForTimeout(500); await p.click(`.cxn[data-e="${b2}"]`, { force: true }); await p.waitForTimeout(500); await p.click('#cxConnect'); await wait(3500); };
await board('E01', 'E07'); await closeAll();
await p.evaluate(() => { game.inside = false; game.world.setInterior(false); });
await cap('Government Records Archive');
await use('cxnpc-nolan'); await wait(1500); await say('As Water Commander', 2500); if (!(await p.evaluate(() => game.sim.cx.flags.archiveAccess))) await say('Show', 3000); await closeAll();
await use('cx_archive', { far: false }); await wait(2000);
for (const d of ['DOC1', 'DOC2', 'DOC3', 'DOC4']) { const el = await p.$(`#win [data-d="${d}"]:not([disabled])`); if (el) { await el.click(); await wait(d === 'DOC4' ? 5000 : 2200); await p.click('#cxBack'); await p.waitForTimeout(500); } }
await closeAll();
await p.evaluate(() => { game.inside = true; game.world.setInterior(true); game.player.teleport(game.world.points.interiorSpawn, 0); });
await use('intelDesk', { far: false }); await board('E08', 'E11'); await board('E10', 'E05'); await closeAll();
await p.evaluate(() => { game.inside = false; game.world.setInterior(false); });
await cap('Engineer Elena Thomas knows the code to Site R-7');
await use('cxnpc-elena'); await wait(1500); await say('signature', 5000); await closeAll();
await use('cx_hatch'); await wait(2500); await skipCine();
await cap('Site R-7: a secret reservoir — finite, contaminated, needs purification');
await use('cx_blast', { far: false }); await wait(22000); await skipCine(); await wait(1000);
await use('cx_quality', { far: false }); await wait(2500); await closeAll(); await use('cx_records', { far: false }); await wait(2500); await closeAll();
await use('cx_rescon', { far: false, dist: 1.5 }); await p.click('#rPur').catch(() => {}); await wait(1500); await p.click('#rPump').catch(() => {}); await wait(4000); await closeAll();
await cap('The central decision: expose, exploit or hide the truth');
await p.evaluate(() => { game.world.setInterior(true); game.inside = true; game.player.teleport(game.world.points.interiorSpawn, 0); });
await use('intelDesk', { far: false }); await p.click('.cxtabs [data-t="decide"]'); await wait(4000); await p.click('[data-p="expose"]'); await wait(2500);
await cap('Emergency broadcast: the truth goes on every screen in the city');
await use('commsDesk', { far: false }); await p.click('#win .actions button >> text=BROADCAST'); await wait(24000); await skipCine(); await wait(1500);
// ---- back to running the city at 4x
await cap('Back to the 72-hour crisis at 4× — moral choices arrive by emergency radio');
await p.evaluate(() => { game.inside = false; game.world.setInterior(false); game.player.teleport(game.world.points.hqDoor.clone().add({ x: 0, y: 0, z: 3, clone() { return this; } }), Math.PI); });
await speed(4);
let lastRepair = 0;
for (let i = 0; i < 900; i++) {
  const s = await p.evaluate(() => ({ h: game.sim.hour, st: game.state, over: game.sim.over, act: game.sim.active.map(a => a.id) }));
  if (s.st === 'ending' || s.st === 'epilogue') break;
  if (s.st === 'play' && s.act.length && Date.now() - lastRepair > 15000) { lastRepair = Date.now(); await p.evaluate(() => { for (const id of ['pipeline_leak', 'tanker_breakdown', 'protest']) if (game.sim.isActive(id)) game.sim.resolveEvent(id); }); }
  if (s.h > 14 && s.h < 15) await cap('');
  if (s.st === 'final') await cap('');
  await wait(1000);
}
// ---- THE FIRST RAIN finale
log('first rain'); await cap('');
await p.waitForFunction(() => !!window.__rain, null, { timeout: 120000 });
await cap('THE FIRST RAIN: one playable minute to catch the storm. AQUA points to the heaviest rain.'); let capT = Date.now();
while (await p.evaluate(() => !window.__rain.st.done)) {
  // like a player: follow AQUA, keep the 2 valves under the heaviest rain open (keys 1-4)
  const keys = await p.evaluate(() => { const { st } = window.__rain, e = game.epi; const want = [0, 1, 2, 3].filter(i => st.tank[i] < 19.8).sort((a, b) => e.int[b] - e.int[a]).slice(0, 2); const k = []; for (let i = 0; i < 4; i++) if (st.open[i] && !want.includes(i)) k.push(i); for (const i of want) if (!st.open[i]) k.push(i); return k; });
  for (const i of keys) await key('Digit' + (i + 1), 250);
  if (capT && Date.now() - capT > 6000) { await cap(''); capT = 0; }
  await p.waitForTimeout(700);
}
log('rain caught', await p.evaluate(() => window.__rain.st.caught.toFixed(1)));
await p.waitForFunction(() => !!document.querySelector('#modal:not(.hidden) #bEnd'), null, { timeout: 200000 }).catch(() => {});
await wait(1000);
log('report/ending'); await wait(36000);
await cap('LAST 100 LITRES — Intel OpenVINO on CPU + GPU · built and tested on an Intel Windows PC'); await wait(5000);
console.log(errs.length ? 'PAGE ERRORS:\n' + errs.join('\n') : 'no page errors');
const vid = p.video(); await ctx.close(); await b.close();
if (vid) { const f = await vid.path(); const out = 'demo-video/last100-demo.webm'; try { renameSync(f, out); } catch (e) { } console.log('video:', out); }
