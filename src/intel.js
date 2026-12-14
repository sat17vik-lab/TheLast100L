// ============================================================================
// Intel OpenVINO bridge — talks to the local AQUA server (intel/aqua_server.py)
// The game is fully playable without it: AQUA then falls back to rules.
// ============================================================================
import { SECTORS, SECTOR_KEYS } from './config.js';

const sameOrigin = location.protocol.startsWith('http') && location.port === '8765';
const BASE = sameOrigin ? '' : 'http://127.0.0.1:8765';

export class IntelAI {
  constructor() { this.status = null; this.connected = false; this.last = null; this.lastAdvice = null; this.busy = false; }
  async req(path, body, ms = 2500) {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(BASE + path, body ? { method: 'POST', body: JSON.stringify(body), signal: c.signal, headers: { 'Content-Type': 'application/json' } } : { signal: c.signal });
      if (!r.ok) throw new Error(r.status); return await r.json();
    } finally { clearTimeout(t); }
  }
  async connect() {
    try { this.status = await this.req('/status', null, 1500); this.connected = !!this.status.ok; }
    catch (e) { this.connected = false; }
    if (!this.poll) this.poll = setInterval(() => this.refresh(), 5000);
    return this.connected;
  }
  async refresh() {
    try { this.status = await this.req('/status', null, 1500); this.connected = true; } catch (e) { if (this.connected) this.connected = false; else if (Math.random() < 0.2) this.connect(); }
  }
  static features(sim, k, store) {
    const x = sim.sec[k], cfg = SECTORS[k]; const hl = Math.max(1, 72 - sim.hour);
    const s = store ?? x.store; const d = cfg.demand * x.demandMul;
    return [Math.min(1, (s / hl) / d), x.stab / 100, sim.trust[cfg.trust] / 100, x.infra / 100, hl / 72, -sim.phase.mod / 10, Math.min(3, s / (d * hl)), x.eff];
  }
  // stores: optional what-if allocation {sector: litres}
  async forecast(sim, stores) {
    if (!this.connected) return null;
    try {
      const r = await this.req('/forecast', { features: SECTOR_KEYS.map(k => IntelAI.features(sim, k, stores ? stores[k] : undefined)) });
      const out = { ms: r.ms, device: r.device, hour: sim.hour, by: {} };
      SECTOR_KEYS.forEach((k, i) => out.by[k] = { now: sim.sec[k].stab, h6: r.pred[i][0], h12: r.pred[i][1] });
      if (!stores) this.last = out;
      return out;
    } catch (e) { return null; }
  }
  // Intel AI plan optimiser: the server scores thousands of candidate allocations in one batched
  // OpenVINO call on every Intel device (CPU / GPU / NPU) and returns the best plan + timings.
  async optimise(sim, avail, current) {
    if (!this.connected) return null;
    const sectors = SECTOR_KEYS.map(k => { const f = IntelAI.features(sim, k, 0), x = sim.sec[k], cfg = SECTORS[k];
      return { d: cfg.demand * x.demandMul, stab: x.stab, trust: sim.trust[cfg.trust], infra: x.infra, hl: Math.max(1, 72 - sim.hour), phase: f[5], eff: x.eff }; });
    try {
      const r = await this.req('/optimise', { sectors, avail, current: SECTOR_KEYS.map(k => current[k]), weights: SECTOR_KEYS.map(k => k === 'hospital' ? 1.3 : 1), seed: Math.floor(sim.hour * 10) }, 8000);
      this.lastOpt = r; return r;
    } catch (e) { return null; }
  }
  summary(sim) {
    const L = [...SECTOR_KEYS].sort((a, b) => sim.sec[a].stab - sim.sec[b].stab).map(k => { const x = sim.sec[k]; const f = this.last?.by[k]; return `${SECTORS[k].name}: stability ${Math.round(x.stab)}%, supply ${Math.round(x.ratio * 100)}% of demand, ${x.store.toFixed(1)} L left, trust ${Math.round(sim.trust[SECTORS[k].trust])}${f ? `, forecast in 12h ${Math.round(f.h12)}%` : ''}`; });
    return `Hour ${Math.floor(sim.hour)} of 72. Unallocated reserve ${sim.reserve.toFixed(1)} L. Active events: ${sim.active.map(a => a.id.replace(/_/g, ' ')).join(', ') || 'none'}.\n` + L.join('\n');
  }
  async advise(sim) {
    if (!this.connected || this.busy) return null;
    this.busy = true;
    try { const r = await this.req('/advise', { summary: this.summary(sim) }, 60000); if (r && r.text) { this.lastAdvice = r; } return r; }
    catch (e) { return null; } finally { this.busy = false; }
  }
  get llmReady() { return this.connected && this.status?.llm?.status === 'ready'; }
  label() { return this.connected ? `Intel OpenVINO · ${this.status.device}` : 'Rule-based (Intel AI server offline)'; }
}
