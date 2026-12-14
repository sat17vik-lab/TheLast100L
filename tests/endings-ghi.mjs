import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path'; const GAME = pathToFileURL(resolve('dist/index.html')).href; import { mkdirSync } from 'node:fs'; mkdirSync('test-shots', { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true });
const errs = [];
for (const E of ['G', 'H', 'I']) {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } }); p.on('pageerror', e => errs.push(E + ' ' + e.message));
  await p.addInitScript(() => { window.__skipEpilogue = true; }); // First Rain finale has its own test (first-rain.mjs)
  await p.goto(GAME); await p.waitForTimeout(3500);
  await p.click('#mNew'); await p.waitForTimeout(800); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  const r = await p.evaluate(E => { const s = game.sim; s.applyAllocation({ hospital: 30, residential: 30, industry: 15, public: 20 }); const c = s.cx;
    ['E01','E02','E05','E06','E07','E08','E09','E10','E11'].forEach(i => c.collect(i, { silent: true })); c.res.found = c.res.entered = true;
    c.choosePath({ G: 'exploit', H: 'hide', I: 'expose' }[E]); if (E === 'I') c.broadcast(); if (E === 'G') s.trust.government = 80;
    s.tick(10); const ev = s.evaluate(); s.over = true; game.endingSequence(ev); return ev.ending + ' ' + ev.info.title; }, E);
  await p.waitForTimeout(1500); await p.screenshot({ path: `test-shots/y_report_${E}.png` });
  await p.evaluate(() => document.getElementById('bEnd').click()); await p.waitForTimeout(9000);
  await p.screenshot({ path: `test-shots/y_end_${E}.png` });
  console.log(E, '->', r, '| screen:', await p.evaluate(() => document.querySelector('#endIn h1')?.textContent));
  await p.close();
}
console.log(errs.join('\n') || 'no errors'); await b.close();
