import { Simulation } from './sim.js';
import { SECTORS, SECTOR_KEYS, FINAL } from './config.js';
import fs from 'fs';
const rows = [];
const R = Math.random;
export function feats(s, k, storeOverride) {
  const x = s.sec[k], cfg = SECTORS[k]; const hl = Math.max(1, 72 - s.hour);
  const store = storeOverride ?? x.store; const d = cfg.demand * x.demandMul;
  const ratio = Math.min(1, (store / hl) / d);
  return [ratio, x.stab / 100, s.trust[cfg.trust] / 100, x.infra / 100, hl / 72, -s.phase.mod / 10, Math.min(3, store / (d * hl)), x.eff];
}
for (let g = 0; g < 1500; g++) {
  const s = new Simulation();
  const a = {}; let left = 95; const ks = [...SECTOR_KEYS].sort(() => R() - 0.5);
  ks.forEach((k, i) => { const v = i === 3 ? left * R() : Math.round(R() * left * 0.6); a[k] = v; left -= v; });
  s.on((t, d) => { if (t === 'dilemma') s.chooseDilemma(d, d.options[Math.floor(R() * d.options.length)]); if (t === 'final') s.chooseFinal(FINAL.options[Math.floor(R() * 2)]); });
  s.applyAllocation(a);
  const snaps = [];
  for (let h = 0; h < 72 && !s.over; h++) {
    if (R() < 0.08) { const av = s.available; const b = {}; let l = av; const kk = [...SECTOR_KEYS].sort(() => R() - 0.5); kk.forEach((k, i) => { const v = i === 3 ? l : l * R() * 0.7; b[k] = v; l -= v; }); s.applyAllocation(b); }
    snaps.push({ h: s.hour, f: Object.fromEntries(SECTOR_KEYS.map(k => [k, feats(s, k)])), stab: Object.fromEntries(SECTOR_KEYS.map(k => [k, s.sec[k].stab])) , alloc: s.history.length});
    s.tick(1);
    for (const ac of [...s.active]) if (R() < 0.3) s.resolveEvent(ac.id);
  }
  // targets: stability 6h and 12h later (only if no reallocation in between would be ideal; ignore)
  for (let i = 0; i + 12 < snaps.length; i++) for (const k of SECTOR_KEYS) rows.push([...snaps[i].f[k], snaps[i + 6].stab[k] / 100, snaps[i + 12].stab[k] / 100]);
}
fs.writeFileSync('data.json', JSON.stringify(rows));
console.log(rows.length);
