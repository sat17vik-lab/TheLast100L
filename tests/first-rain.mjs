import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path'; const GAME = pathToFileURL(resolve('dist/index.html')).href; import { mkdirSync } from 'node:fs'; mkdirSync('test-shots', { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true });
const errs = [];
const p = await b.newPage({ viewport: { width: 1366, height: 768 } }); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await p.goto(GAME); await p.waitForTimeout(3500);
await p.click('#mNew'); await p.waitForTimeout(800); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
await p.evaluate(() => { const s = game.sim; s.applyAllocation({ hospital: 25, residential: 20, industry: 25, public: 25 }); s.tick(10); const ev = s.evaluate(); s.over = true; window.__ev = ev; game.endingSequence(ev); });
const shot = async (n, w) => { await p.waitForTimeout(w); await p.screenshot({ path: 'test-shots/rain_' + n + '.png' }); };
await shot('01_intro', 2500); await shot('02_fountain', 4300);
await p.waitForFunction(() => !!window.__rain, null, { timeout: 30000 });
// play: keep the 2 heaviest non-full valves open
const t0 = Date.now(); let n = 0;
while (await p.evaluate(() => !window.__rain.st.done)) {
  await p.evaluate(() => { const { st, toggle } = window.__rain, e = game.epi; const want = [0,1,2,3].filter(i => st.tank[i] < 19.8).sort((a, b) => e.int[b] - e.int[a]).slice(0, 2); for (let i = 0; i < 4; i++) if (st.open[i] && !want.includes(i)) toggle(i); for (const i of want) if (!st.open[i]) toggle(i); });
  if (n === 6 || n === 30) await p.screenshot({ path: `test-shots/rain_03_${n}.png` });
  n++; await p.waitForTimeout(500);
}
console.log('rain game secs', (Date.now() - t0) / 1000, await p.evaluate(() => JSON.stringify({ caught: window.__rain.st.caught.toFixed(1), lost: window.__rain.st.lost.toFixed(1), tank: window.__rain.st.tank.map(x => x.toFixed(1)) })));
await shot('04_result', 1500);
const shots = [['05_morning', 6000], ['06_tanks', 5000], ['07_pits', 5200], ['08_industry', 5000], ['09_hospital', 5000], ['10_year', 2000], ['11_green', 4000], ['12_fountain', 5500], ['13_noqueue', 5000], ['14_sweep', 5000], ['15_msg', 4500]];
for (const [nm, w] of shots) await shot(nm, w);
await p.waitForSelector('#bEnd', { timeout: 20000 }); await shot('16_report', 500);
await p.evaluate(() => document.getElementById('bEnd').click()); await shot('17_end', 9000);
console.log('ending', await p.evaluate(() => document.querySelector('#endIn h1')?.textContent + ' | ' + document.querySelector('#endIn').innerText.slice(-260)));
const real = errs.filter(e => !e.includes('ERR_CONNECTION_REFUSED'));
console.log(real.join('\n') || 'no errors'); await b.close(); console.log(real.length ? 'FIRST RAIN: FAIL' : 'FIRST RAIN: PASS'); process.exit(real.length ? 1 : 0);
