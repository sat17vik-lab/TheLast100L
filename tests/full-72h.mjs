import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path'; const GAME = pathToFileURL(resolve('dist/index.html')).href; import { mkdirSync } from 'node:fs'; mkdirSync('test-shots', { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', e => errs.push('PAGEERROR: ' + e.message + e.stack));
await p.addInitScript(() => { window.__skipEpilogue = true; }); // First Rain finale has its own test (first-rain.mjs)
await p.goto(GAME);
await p.waitForTimeout(4000);
await p.click('#mNew'); await p.waitForTimeout(500); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
// talk to menon facing him
await p.evaluate(() => { game.player.teleport({x:-58, y:0, z:-58}, 0); game.player.pitch = -0.05; });
await p.waitForTimeout(1000);
console.log('prompt:', await p.textContent('#prompt'));
await p.keyboard.press('KeyE'); await p.waitForTimeout(1500);
await p.screenshot({ path: 'test-shots/talk.png' });
await p.keyboard.press('Digit2'); await p.waitForTimeout(800);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// allocate programmatically
await p.evaluate(() => { game.sim.applyAllocation({hospital:28,residential:30,industry:17,public:20}); game.afterAllocation(); });
// decisions automatically: loop ticking and picking option 0
for (let i = 0; i < 80; i++) {
  await p.evaluate(() => { if (!game.ui.modalOpen && game.state === 'play') game.sim.tick(1); });
  await p.waitForTimeout(120);
  const st = await p.evaluate(() => ({ modal: game.ui.modalOpen, state: game.state, h: game.sim.hour }));
  if (st.modal && st.state === 'play') { await p.waitForTimeout(700); await p.screenshot({ path: 'test-shots/dec' + Math.floor(st.h) + '.png' }); await p.click(st.h > 40 ? '.opt.c' : '.opt.b'); }
  if (st.state === 'final') break;
}
console.log('hour', await p.evaluate(() => game.sim.hour));
// final sequence scenes
for (let i = 0; i < 6; i++) { await p.waitForTimeout(3500); await p.screenshot({ path: 'test-shots/fin' + i + '.png' }); if (await p.evaluate(() => game.cine)) await p.keyboard.press('Enter'); }
await p.waitForTimeout(1500);
await p.screenshot({ path: 'test-shots/final5.png' });
await p.click('.opt.b');
for (let i = 0; i < 3; i++) { await p.waitForTimeout(3000); await p.screenshot({ path: 'test-shots/react' + i + '.png' }); if (await p.evaluate(() => game.cine)) await p.keyboard.press('Enter'); }
await p.waitForTimeout(12000);
await p.screenshot({ path: 'test-shots/report.png' });
await p.click('#bEnd');
await p.waitForTimeout(10000);
await p.screenshot({ path: 'test-shots/ending.png' });
console.log(await p.evaluate(() => JSON.stringify(game.sim.evaluate().ending)));
console.log(errs.join('\n'));
await b.close();
