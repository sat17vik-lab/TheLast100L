// Conspiracy playthrough. Usage: node t13.mjs <expose|exploit|hide>
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path'; const GAME = pathToFileURL(resolve('dist/index.html')).href; import { mkdirSync } from 'node:fs'; mkdirSync('test-shots', { recursive: true });
const PATH = process.argv[2] || 'expose';
const b = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true });
const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERROR: ' + e.message + '\n' + e.stack));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_CONNECTION_REFUSED') && !m.text().includes('Failed to load resource')) errs.push('CONSOLE: ' + m.text()); });
await p.addInitScript(() => { window.__skipEpilogue = true; }); // First Rain finale has its own test (first-rain.mjs)
await p.goto(GAME); await p.waitForTimeout(4000);
await p.click('#mNew'); await p.waitForTimeout(1000); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
const W = ms => p.waitForTimeout(ms);
const cx = () => p.evaluate(() => { const c = game.sim.cx; return { ev: Object.keys(c.evidence).filter(k => c.has(k)), links: Object.keys(c.links), loc: Object.keys(c.locations), obj: c.objective, path: c.path, res: { ...c.res, ledger: c.res.ledger.length }, sus: Math.round(c.suspicion), aw: Math.round(c.awareness), flags: c.flags }; });
const closeAll = async () => { for (let i = 0; i < 4; i++) { const dec = await p.$('#win.dec [data-i="0"]'); if (!dec || await p.evaluate(() => !game.ui.modalOpen)) break; console.log('  (dilemma: ' + await p.textContent('#win h2') + ' -> option A)'); await dec.click(); await W(700); }
  for (let i = 0; i < 3; i++) { const st = await p.evaluate(() => ({ m: game.ui.modalOpen, d: game.ui.dlgOpen })); if (!st.m && !st.d) return; await p.keyboard.press('Escape'); await W(300); } };
// walk up to an interactable for real: stand 1.3 m away, face it, read the prompt, press E
const use = async (id, label) => {
  await closeAll();
  const r = await p.evaluate(id => { const it = game.world.interactables.find(i => i.id === id); if (!it) return 'MISSING ' + id; const t = it.pos; const pl = game.player;
    let best = null; for (const a of [0, 1.57, 3.14, 4.71, 0.78, 2.35, 3.92, 5.5]) { const x = t.x + Math.sin(a) * 1.3, z = t.z + Math.cos(a) * 1.3; pl.pos.set(x, 0, z); pl.yaw = Math.atan2(-(t.x - x), -(t.z - z)); pl.pitch = Math.atan2(t.y - 1.65, 1.3) * 0.8; const c = game.currentInteractable(); if (c && c.id === id) { best = a; break; } }
    return best === null ? 'NOT REACHABLE ' + id : 'ok'; }, id);
  await W(150);
  const pr = await p.textContent('#prompt');
  await p.keyboard.press('KeyE'); await W(900);
  console.log(`  [${id}] | prompt="${pr}" | ${await p.evaluate(() => (document.querySelector('#win h2')?.textContent || '') + (game.ui.dlgOpen ? ' DLG:' + document.querySelector('#dlg .nm')?.textContent : ''))}`);
};
const say = async (re) => { const btns = await p.$$('#dlg .opts button'); for (const bt of btns) { const t = await bt.textContent(); if (new RegExp(re, 'i').test(t)) { await bt.click(); await W(700); console.log('    > ' + t.slice(1, 80) + '\n      "' + (await p.evaluate(() => document.querySelector('#dtxt')?.dataset ? game.ui.dlgOpts && document.querySelector('#dtxt').textContent : '')).slice(0, 90) + '"'); return true; } } console.log('    !! no option ' + re + ' among: ' + (await Promise.all(btns.map(b => b.textContent()))).join(' | ')); return false; };
const tick = h => p.evaluate(h => game.sim.tick(h), h);
const skipCine = async () => { for (let i = 0; i < 30; i++) { const c = await p.evaluate(() => !!game.cine); if (!c) return; await p.keyboard.press('Enter'); await W(400); } };

// allocate + start
await p.evaluate(() => { game.sim.applyAllocation({ hospital: 30, residential: 30, industry: 15, public: 20 }); game.afterAllocation(); });
console.log('hour', await p.evaluate(() => game.sim.hour));
await tick(5.5); await W(500);
console.log('after tip:', (await cx()).loc, (await cx()).obj);
// surface pipeline
await use('cx_pipe'); await p.screenshot({ path: 'test-shots/x_pipe.png' });
await use('cx_meter'); await use('cx_maint');
await use('cxnpc-brooks'); await say('meter'); await closeAll();
console.log('ev', (await cx()).ev, 'key', (await cx()).flags.tunnelKey);
await use('cx_hatch'); await W(1500); await p.screenshot({ path: 'test-shots/x_cine1.png' }); await skipCine(); await W(800);
console.log('inFacility', await p.evaluate(() => game.world.inFacility), await p.textContent('#district'));
await use('cx_tterm'); await p.screenshot({ path: 'test-shots/x_tunnel.png' });
await use('cx_blast'); await closeAll();
await use('cx_fexit'); await W(1200);
// factory
await use('cx_tanks'); await use('cx_office');
console.log('factoryReady', (await cx()).flags.factoryDecisionReady);
await use('cxnpc-reed'); await say('Explain'); await say('DECISION'); await W(600); await p.screenshot({ path: 'test-shots/x_factory.png' });
const fc = PATH === 'expose' ? 0 : PATH === 'exploit' ? 2 : 1;
await p.click(`#win [data-i="${fc}"]`); await W(600);
console.log('factory choice', await p.evaluate(() => game.sim.cx.factoryChoice), 'reserve', await p.evaluate(() => game.sim.reserve.toFixed(1)));
// board: connect E01 + E07 (or E05+E06)
const HQ = async () => { await p.evaluate(() => { game.player.teleport({ x: 0, y: 0, z: 14, clone() { return this; } }, 0); }); await use('hq_door' ); };
await p.evaluate(() => { game.inside = true; game.world.setInterior(true); game.player.teleport(game.world.points.interiorSpawn, 0); });
await W(600);
await use('intelDesk'); await W(400); await p.screenshot({ path: 'test-shots/x_dash_case.png' });
const board = async (a, b2) => { await p.click('.cxtabs [data-t="board"]'); await W(300); await p.click(`.cxn[data-e="${a}"]`, { force: true }); await p.click(`.cxn[data-e="${b2}"]`, { force: true }); await p.click('#cxConnect'); await W(300); console.log(`  connect ${a}+${b2}:`, await p.textContent('#cxMsg')); };
await board('E01', 'E02'); // wrong pair
await board(await p.evaluate(() => game.sim.cx.has('E07') ? 'E01' : 'E05'), await p.evaluate(() => game.sim.cx.has('E07') ? 'E07' : 'E06'));
await p.screenshot({ path: 'test-shots/x_board.png' });
await p.click('.cxtabs [data-t="journal"]'); await W(300); await p.click('.cxe.got >> nth=0'); await W(300); await p.screenshot({ path: 'test-shots/x_journal.png' });
await closeAll();
// archive
await p.evaluate(() => { game.inside = false; game.world.setInterior(false); });
await use('cxnpc-nolan'); await say('As Water Commander'); if (!(await cx()).flags.archiveAccess) await say('Show'); await closeAll();
console.log('archiveAccess', (await cx()).flags.archiveAccess);
await use('cx_archive'); await W(300); await p.screenshot({ path: 'test-shots/x_archive.png' });
for (const d of ['DOC1', 'DOC2', 'DOC3', 'DOC4']) { const ok = await p.$(`#win [data-d="${d}"]:not([disabled])`); if (ok) { await ok.click(); await W(400); if (d === 'DOC2') await p.screenshot({ path: 'test-shots/x_doc.png' }); await p.click('#cxBack'); await W(300); } else console.log('  locked', d); }
await closeAll();
console.log('ev', (await cx()).ev.join(','));
await p.evaluate(() => { game.inside = true; game.world.setInterior(true); game.player.teleport(game.world.points.interiorSpawn, 0); }); await W(400);
await use('intelDesk'); await board('E08', 'E11'); await board('E10', 'E05'); await closeAll();
console.log('links', (await cx()).links, 'loc', (await cx()).loc);
// reservoir access
await p.evaluate(() => { game.inside = false; game.world.setInterior(false); });
if (PATH === 'exploit') { await use('cxnpc-voss'); await say('memo'); await say('discreet'); await closeAll(); }
else { await use('cxnpc-elena'); await say('signature'); await closeAll(); }
console.log('res found', (await cx()).res.found, 'elenaInside', (await cx()).flags.elenaInside);
await use('cx_hatch'); await W(1500); await skipCine();
await use('cx_blast'); await W(2000); await p.screenshot({ path: 'test-shots/x_cine2.png' }); await skipCine(); await W(800);
console.log('entered', (await cx()).res.entered, 'centralReady', await p.evaluate(() => game.sim.cx.centralReady), 'count', (await cx()).ev.length);
await use('cx_quality'); await use('cx_records');
await use('cx_rescon'); await p.screenshot({ path: 'test-shots/x_rescon0.png' });
await p.click('#rPur'); await W(300); console.log('  purify msg:', await p.textContent('#rMsg').catch(() => ''));
await p.click('#rPump').catch(() => {}); await W(300); console.log('  pump msg:', await p.textContent('#rMsg').catch(() => ''));
await closeAll();
await tick(5); await W(300);
console.log('res after 5h', (await cx()).res);
// central decision
await p.evaluate(() => { game.world.setInterior(true); game.inside = true; game.player.teleport(game.world.points.interiorSpawn, 0); }); await W(400);
await use('intelDesk'); await p.click('.cxtabs [data-t="decide"]'); await W(300); await p.screenshot({ path: 'test-shots/x_decide.png' });
await p.click(`[data-p="${PATH}"]`); await W(800);
console.log('path', (await cx()).path, 'obj', (await cx()).obj); await tick(1.5);
// transfer
await p.evaluate(() => { game.inside = true; game.world.setInterior(true, 'facility'); game.player.teleport(game.world.points.facHall, 0); }); await W(500);
await use('cx_rescon'); await W(300);
const opts = await p.$$eval('#rDest option', o => o.map(x => x.value)); console.log('  dests', opts.join(','));
await p.click('#rGo'); await W(300); console.log('  transfer msg:', await p.textContent('#rMsg'));
await p.screenshot({ path: 'test-shots/x_rescon1.png' }); await closeAll();
console.log('res', (await cx()).res, 'reserve', await p.evaluate(() => game.sim.reserve.toFixed(2)));
if (PATH === 'expose') {
  await p.evaluate(() => { game.world.setInterior(true); game.inside = true; game.player.teleport(game.world.points.interiorSpawn, 0); }); await W(400);
  await use('commsDesk'); await p.click('#win .actions button >> text=BROADCAST'); await W(5500); await p.screenshot({ path: 'test-shots/x_cine3.png' }); await skipCine(); await W(500);
  console.log('broadcast', (await cx()).res && await p.evaluate(() => game.sim.cx.broadcastDone), 'aw', (await cx()).aw);
}
await p.screenshot({ path: 'test-shots/x_hud.png' });
// save / load
await p.evaluate(() => game.save());
const before = await cx();
await p.reload(); await W(4000); await p.click('#mCont'); await W(1500);
const after = await cx();
console.log('save/load equal:', JSON.stringify(before) === JSON.stringify(after), 'zone', await p.evaluate(() => game.world.inFacility));
// run to the end (fast): tick to hour 71.9 answering dilemmas, then finish and play the ending scene
await p.evaluate(() => { const s = game.sim; let it = 0; while (s.hour < 71.9 && !s.over && it++ < 400) { s.paused = false; s.tick(0.25); if (game.pendingDilemma) { const d = game.pendingDilemma; game.pendingDilemma = null; s.chooseDilemma(d, d.options[0]); } } game.pendingFinal = false; });
const evn = await p.evaluate(() => { const ev = game.sim.evaluate(); game.sim.over = true; game.endingSequence(ev); return ev.ending + ' ' + ev.info.title + ' | cx ' + JSON.stringify(ev.cx); });
console.log('ENDING', evn);
await W(1500); await p.screenshot({ path: `test-shots/x_report_${PATH}.png` }); await p.click('#bEnd'); await W(9000); await p.screenshot({ path: `test-shots/x_ending_${PATH}.png` });
console.log('ending screen:', await p.evaluate(() => document.querySelector('#endIn .lab')?.textContent + ' / ' + document.querySelector('#endIn h1')?.textContent));
console.log(errs.join('\n') || 'no errors');
await b.close();
