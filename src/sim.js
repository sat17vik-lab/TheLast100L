// ============================================================================
// LAST 100 LITRES — simulation core (gameplay logic, no rendering, no DOM)
// Subsystems: Water management, Sector management, Time simulation, Random
// events, Trust, Moral decisions, Leadership, Decision history, Consequence
// scheduler, City stability, Ending evaluation, SaveGame.
// ============================================================================
import { WATER, SECTORS, SECTOR_KEYS, TRUST_GROUPS, THRESHOLDS, PHASES, DILEMMAS, FINAL, EVENTS, NPCS, ENDINGS } from './config.js';
import { Conspiracy } from './conspiracy.js';
import { CX_ENDINGS } from './cxdata.js';

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const r1 = v => Math.round(v * 10) / 10;

export function statusOf(stab) {
  return stab >= THRESHOLDS.stable ? 'stable' : stab >= THRESHOLDS.warning ? 'warning' : 'critical';
}
export function bandOf(stab) {
  return stab >= 70 ? 'high' : stab >= 45 ? 'mid' : stab >= 25 ? 'low' : 'critical';
}

export class Simulation {
  constructor() {
    this.listeners = [];
    this.reset();
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const l of this.listeners) l(type, data); }

  reset() {
    this.hour = 0;
    this.started = false;     // time starts after first allocation is confirmed
    this.over = false;
    this.reserve = WATER.total - WATER.sealed; // allocatable, not yet allocated
    this.sealed = WATER.sealed;
    this.discovered = 0; this.lost = 0; this.diverted = 0;
    this.sec = {};
    for (const k of SECTOR_KEYS) {
      this.sec[k] = { store: 0, stab: 62, infra: 70, ratio: 0, demandMul: 1, demandUntil: 0, eff: 1, effUntil: 0,
        consumed: 0, ratioSum: 0, ratioN: 0, prod: 100, shutdownUntil: 0, received: 0 };
    }
    this.trust = {}; for (const g in TRUST_GROUPS) this.trust[g] = 50;
    this.lead = { compassion: 50, fairness: 50, publicResp: 50, medical: 50, economic: 50, honesty: 50, crisis: 50 };
    this.flags = {};
    this.history = [];
    this.mods = [];           // temporary stability target modifiers
    this.active = [];         // active events {id, until, resolvable}
    this.scheduled = [];      // consequence scheduler {hour, event, chanceByTrust}
    this.cooldown = {}; this.fired = {};
    this.promises = [];
    this.dilemmasDone = {};
    this.final = null; this.finalTriggered = false;
    this.leakImmuneUntil = 0;
    this.stdSum = 0; this.stdN = 0;
    this.stats = { events: 0, resolved: 0, promisesKept: 0, promisesBroken: 0 };
    this.tipsUsed = {};
    this.lastWholeHour = 0;
    this.cx = new Conspiracy(this);
    this.log('Emergency reserve of 100 L delivered. 5 L sealed under Protocol 72-5 for the final emergency.', 'water');
  }

  // ---------------------------------------------------------------- helpers
  get cityStability() {
    let s = 0; for (const k of SECTOR_KEYS) s += this.sec[k].stab * SECTORS[k].weight; return s;
  }
  get avgTrust() { const v = Object.values(this.trust); return v.reduce((a, b) => a + b, 0) / v.length; }
  get totalStored() { return SECTOR_KEYS.reduce((a, k) => a + this.sec[k].store, 0); }
  get available() { return this.reserve + this.totalStored; }
  get cityWater() { return this.reserve + this.totalStored + this.sealed; }
  get hoursLeft() { return Math.max(0, WATER.hoursTotal - this.hour); }
  get phase() { let p = PHASES[0]; for (const ph of PHASES) if (this.hour >= ph.from) p = ph; return p; }
  clock() {
    const t = WATER.startHour + this.hour; const day = Math.floor(t / 24) + 1; const h = Math.floor(t % 24); const m = Math.floor((t % 1) * 60);
    return { day, h, m, text: `DAY ${day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, tod: (t % 24) / 24 };
  }
  log(text, type = 'info', delta = null) {
    const e = { hour: r1(this.hour), text, type, delta };
    this.history.push(e); this.emit('log', e);
  }
  addTrust(g, d) { if (!(g in this.trust)) return; this.trust[g] = clamp(this.trust[g] + d); }
  addStab(k, d, hold = 8) {
    this.sec[k].stab = clamp(this.sec[k].stab + d);
    this.mods.push({ k, v: d * 0.6, until: this.hour + hold });
  }
  addLead(o) { for (const k in o) this.lead[k] = clamp(this.lead[k] + o[k]); }

  // ------------------------------------------------- water allocation system
  // newStores: {hospital, residential, industry, public} — the full desired
  // amount held by each sector (redistribution permitted).
  validateAllocation(ns) {
    let sum = 0;
    for (const k of SECTOR_KEYS) { if (!(ns[k] >= 0)) return { ok: false, msg: 'Invalid value' }; sum += ns[k]; }
    if (sum > this.available + 1e-6) return { ok: false, msg: `Exceeds available water (${r1(this.available)} L)` };
    return { ok: true, sum, remaining: this.available - sum };
  }
  applyAllocation(ns) {
    const v = this.validateAllocation(ns); if (!v.ok) return v;
    const first = !this.started;
    const changes = [];
    for (const k of SECTOR_KEYS) {
      const d = ns[k] - this.sec[k].store;
      if (Math.abs(d) < 0.05) continue;
      const g = SECTORS[k].trust;
      if (first) {
        // judge against a fair share of the 95 allocatable litres
        const fair = (WATER.total - WATER.sealed) * SECTORS[k].demand / 2.1;
        this.addTrust(g, clamp((ns[k] / fair - 0.85) * 22, -18, 14));
      } else if (d > 0) this.addTrust(g, Math.min(10, d * 0.7));
      else this.addTrust(g, Math.max(-16, d * 1.0));
      if (d > 0) this.sec[k].received += d;
      this.sec[k].store = ns[k];
      changes.push(`${SECTORS[k].name} ${d > 0 ? '+' : ''}${r1(d)} L`);
    }
    this.reserve = v.remaining;
    if (changes.length) this.log((first ? 'Initial allocation: ' : 'Redistribution: ') + changes.join(', ') + `. Unallocated: ${r1(this.reserve)} L`, 'water');
    if (first) { this.started = true; this.emit('started'); }
    // a redistribution while a sector is critical shows crisis management
    if (!first && changes.length) this.addLead({ crisis: 1 });
    this.emit('allocation');
    return { ok: true };
  }

  moveWater(move, reason) {
    if (!move) return 0;
    let need = move.litres, taken = 0;
    const fromReserve = Math.min(need, this.reserve); this.reserve -= fromReserve; taken += fromReserve; need -= fromReserve;
    if (need > 0.01) {
      const pool = move.from.reduce((a, k) => a + this.sec[k].store, 0);
      if (pool > 0) {
        const take = Math.min(need, pool);
        for (const k of move.from) { const part = take * this.sec[k].store / pool; this.sec[k].store -= part; }
        taken += take;
      }
    }
    if (move.to) { this.sec[move.to].store += taken; this.sec[move.to].received += taken; }
    else { this.diverted += taken; }
    this.log(`${reason}: ${r1(taken)} L ${move.to ? 'to ' + SECTORS[move.to].name : 'diverted out of public supply'}` + (fromReserve < taken ? ` (${r1(taken - fromReserve)} L pulled from ${move.from.map(k => SECTORS[k].name).join('/')})` : ''), 'water', taken);
    return taken;
  }

  // ------------------------------------------------------- time simulation
  tick(dtHours) {
    if (!this.started || this.over || this.paused) return;
    while (dtHours > 1e-6 && !this.over && !this.paused) {
      const step = Math.min(dtHours, 0.25);
      this.step(step); dtHours -= step;
    }
  }
  step(dt) {
    this.hour = Math.min(WATER.hoursTotal, this.hour + dt);
    const hl = Math.max(0.5, WATER.hoursTotal - this.hour + dt);
    const phaseMod = this.phase.mod;
    this.mods = this.mods.filter(m => m.until > this.hour);
    // leaks drain water
    for (const a of this.active) {
      const ev = EVENTS[a.id];
      if (ev.leak) {
        let loss = ev.leak * dt; const s = this.sec.industry;
        const fromStore = Math.min(loss, s.store); s.store -= fromStore; loss -= fromStore;
        const fromRes = Math.min(loss, this.reserve); this.reserve -= fromRes;
        this.lost += fromStore + fromRes;
      }
    }
    const ratios = [];
    for (const k of SECTOR_KEYS) {
      const s = this.sec[k], cfg = SECTORS[k];
      if (s.demandUntil && this.hour > s.demandUntil) { s.demandMul = 1; s.demandUntil = 0; }
      if (s.effUntil && this.hour > s.effUntil) { s.eff = 1; s.effUntil = 0; }
      const demand = cfg.demand * s.demandMul;
      const rate = Math.min(demand, s.store / hl);
      const use = Math.min(s.store, rate * dt);
      s.store -= use; s.consumed += use;
      s.ratio = clamp((rate * s.eff) / demand, 0, 1);
      s.ratioSum += s.ratio * dt; s.ratioN += dt;
      ratios.push(s.ratio);
      // infrastructure condition
      if (s.ratio < 0.5) s.infra = clamp(s.infra - (0.5 - s.ratio) * 1.6 * dt);
      else if (s.ratio > 0.8) s.infra = clamp(s.infra + 0.25 * dt);
      // stability target
      let modSum = 0; for (const m of this.mods) if (m.k === k) modSum += m.v;
      const tr = this.trust[cfg.trust];
      let target = 10 + 82 * Math.pow(s.ratio, 0.85) + (tr - 50) * 0.16 + (s.infra - 60) * 0.12 + phaseMod + modSum;
      if (k === 'industry' && this.hour < s.shutdownUntil) target -= 12;
      if (this.isActive('protest') && (k === 'residential' || k === 'public')) target -= 5;
      target = clamp(target);
      s.stab = clamp(s.stab + (target - s.stab) * (1 - Math.exp(-0.16 * dt)));
      s.prod = k === 'industry' ? (this.hour < s.shutdownUntil ? 0 : clamp(s.stab * 1.15)) : clamp(s.stab * 1.05);
      // trust drifts with how well each group is supplied
      this.addTrust(cfg.trust, (s.ratio - 0.6) * 1.3 * dt);
    }
    this.addTrust('government', (this.cityStability - 50) * 0.025 * dt);
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const std = Math.sqrt(ratios.reduce((a, b) => a + (b - mean) ** 2, 0) / ratios.length);
    this.stdSum += std * dt; this.stdN += dt;

    // hourly systems
    const whole = Math.floor(this.hour);
    while (this.lastWholeHour < whole) { this.lastWholeHour++; this.hourly(this.lastWholeHour); }
    this.emit('tick');
    if (this.hour >= WATER.hoursTotal - 1e-6) this.finish();
  }

  hourly(h) {
    this.cx.hourly(h);
    // expire events
    for (const a of [...this.active]) {
      if (h >= a.until) {
        this.active.splice(this.active.indexOf(a), 1);
        const ev = EVENTS[a.id];
        if (ev.resolve) { this.log(`${ev.title} ended without intervention.`, 'event'); this.addLead({ crisis: -4 }); }
        if (a.id === 'tanker_breakdown') { this.sec.residential.eff = 1; }
        this.emit('eventEnd', a);
      }
    }
    // promises
    for (const p of [...this.promises]) {
      if (h >= p.deadline) {
        this.promises.splice(this.promises.indexOf(p), 1);
        const kept = this.sec[p.sector].received > p.receivedAt + 0.5;
        const g = SECTORS[p.sector].trust;
        if (kept) { this.addTrust(g, 6); this.addLead({ honesty: 5 }); this.stats.promisesKept++; this.log(`Promise to ${p.npcName} kept.`, 'trust'); }
        else { this.addTrust(g, -14); this.addLead({ honesty: -9 }); this.stats.promisesBroken++; this.log(`Promise to ${p.npcName} broken. ${SECTORS[p.sector].name} trust collapses.`, 'trust'); this.emit('alert', { title: 'Promise Broken', text: `${p.npcName} waited for water you promised. It never came.`, sev: 'warn' }); }
      }
    }
    // consequence scheduler
    for (const s of [...this.scheduled]) {
      if (h >= s.hour) {
        this.scheduled.splice(this.scheduled.indexOf(s), 1);
        let go = true;
        if (s.chanceByTrust) go = Math.random() < clamp(0.9 - this.trust[s.chanceByTrust] / 200, 0.35, 0.9);
        if (go) this.fireEvent(s.event);
      }
    }
    // random / conditional events
    if (h >= 2 && !this.finalTriggered) {
      for (const id in EVENTS) {
        const ev = EVENTS[id];
        if (ev.scheduledOnly || this.isActive(id)) continue;
        if (ev.once && this.fired[id]) continue;
        if (ev.minHour && h < ev.minHour) continue;
        if (this.cooldown[id] && h < this.cooldown[id]) continue;
        if (ev.cond && !ev.cond(this)) continue;
        if (id === 'pipeline_leak' && h < this.leakImmuneUntil) continue;
        let ch = ev.chance;
        if (id === 'pipeline_leak') ch *= 1 + (60 - this.sec.industry.infra) / 40;
        if (Math.random() < ch) { this.fireEvent(id); break; }
      }
    }
    // dilemmas
    for (const d of DILEMMAS) {
      if (!this.dilemmasDone[d.id] && h >= d.hour && !this.pendingDilemma) {
        this.pendingDilemma = d; this.paused = true; this.emit('dilemma', d); break;
      }
    }
    // final 5 litres — triggered by real game conditions
    if (!this.finalTriggered && !this.pendingDilemma) {
      const both = this.sec.hospital.stab < 25 && this.sec.residential.stab < 25;
      if (h >= FINAL.triggerHour || (h >= FINAL.earlyHour && both)) {
        this.finalTriggered = true; this.paused = true;
        this.log(`Final emergency at hour ${h}. Hospital ${Math.round(this.sec.hospital.stab)}% / Residential ${Math.round(this.sec.residential.stab)}%. Sealed reserve: ${this.sealed} L.`, 'decision');
        this.emit('final');
      }
    }
  }

  isActive(id) { return this.active.some(a => a.id === id); }

  fireEvent(id) {
    const ev = EVENTS[id]; if (!ev) return;
    this.fired[id] = true; this.cooldown[id] = this.hour + (ev.cooldown || 12);
    this.stats.events++;
    if (ev.stab) for (const k in ev.stab) this.addStab(k, ev.stab[k]);
    if (ev.trust) for (const g in ev.trust) this.addTrust(g, ev.trust[g]);
    if (ev.reserve) { this.reserve += ev.reserve; this.discovered += ev.reserve; this.log(`${ev.title}: +${ev.reserve} L added to the unallocated reserve.`, 'water', ev.reserve); }
    if (ev.infraAll) for (const k of SECTOR_KEYS) this.sec[k].infra = clamp(this.sec[k].infra + ev.infraAll);
    if (ev.infraWorst || ev.stabWorst) {
      const worst = SECTOR_KEYS.reduce((a, k) => this.sec[k].infra < this.sec[a].infra ? k : a, 'hospital');
      this.sec[worst].infra = clamp(this.sec[worst].infra + (ev.infraWorst || 0)); this.addStab(worst, ev.stabWorst || 0);
    }
    if (ev.cx) ev.cx(this);
    if (ev.shutdown) this.sec.industry.shutdownUntil = this.hour + ev.shutdown;
    if (ev.efficiency) for (const k in ev.efficiency) { this.sec[k].eff = ev.efficiency[k]; this.sec[k].effUntil = this.hour + (ev.resolve ? ev.resolve.hours : 8); }
    const dur = ev.resolve ? ev.resolve.hours : (ev.protest || ev.shutdown || 6);
    if (ev.resolve || ev.protest || ev.leak) this.active.push({ id, until: Math.floor(this.hour) + dur, start: this.hour });
    this.log(`EVENT — ${ev.title}: ${ev.text}`, 'event');
    this.emit('event', { id, ev });
  }

  resolveEvent(id) {
    const a = this.active.find(x => x.id === id); if (!a) return false;
    this.active.splice(this.active.indexOf(a), 1);
    this.stats.resolved++; this.addLead({ crisis: 5 });
    const ev = EVENTS[id];
    if (id === 'tanker_breakdown') { this.sec.residential.eff = 1; this.sec.residential.effUntil = 0; this.addTrust('residents', 4); }
    if (id === 'pipeline_leak') { this.addTrust('workers', 4); this.sec.industry.infra = clamp(this.sec.industry.infra + 8); }
    if (id === 'protest') {
      if (this.trust.residents >= 40) { this.addTrust('residents', 6); this.addStab('residential', 4); }
      else { this.addTrust('residents', 2); }
    }
    this.log(`Resolved on site: ${ev.title}.`, 'event');
    this.emit('eventEnd', a);
    return true;
  }

  // ------------------------------------------------------- moral decisions
  chooseDilemma(d, opt) {
    let moved = 0;
    if (opt.move) moved = this.moveWater(opt.move, d.title);
    const scale = opt.move ? Math.max(0.4, moved / opt.move.litres) : 1; // less water delivered = weaker effect
    for (const k in opt.stab || {}) this.addStab(k, opt.stab[k] > 0 ? opt.stab[k] * scale : opt.stab[k], 12);
    for (const g in opt.trust || {}) this.addTrust(g, opt.trust[g] > 0 ? opt.trust[g] * scale : opt.trust[g]);
    if (opt.infra) for (const k of SECTOR_KEYS) this.sec[k].infra = clamp(this.sec[k].infra + opt.infra);
    this.addLead(opt.lead || {});
    this.flags[opt.flag] = true;
    for (const s of opt.schedule || []) this.scheduled.push({ hour: Math.floor(this.hour) + s.in, event: s.event, chanceByTrust: s.chanceByTrust });
    this.dilemmasDone[d.id] = opt.id;
    this.log(`DECISION — ${d.title}: ${opt.label}.`, 'decision');
    this.pendingDilemma = null; this.paused = false;
    this.emit('decided', { d, opt });
  }

  chooseFinal(opt) {
    const litres = this.sealed;
    this.sec[opt.to].store += litres; this.sec[opt.to].received += litres; this.sealed = 0;
    // previous trust shapes how strongly people react
    for (const k in opt.stab) this.addStab(k, opt.stab[k], 10);
    for (const g in opt.trust) this.addTrust(g, opt.trust[g]);
    this.addLead(opt.lead);
    this.final = opt.id; this.flags['final_' + opt.id] = true;
    this.log(`THE FINAL ${litres} LITRES — allocated to the ${opt.to === 'hospital' ? 'hospital' : 'residential shelter'}.`, 'decision', litres);
    this.paused = false;
    this.emit('finalDecided', opt);
  }

  // ---------------------------------------------------------- NPC system
  npcState(npc) {
    const s = this.sec[npc.sector];
    const t = this.trust[npc.trust];
    return { band: bandOf(s.stab), trust: t, trustBand: t >= 65 ? 'high' : t >= 35 ? 'medium' : 'low' };
  }
  promise(npc) {
    if (this.promises.some(p => p.npc === npc.id)) return false;
    this.promises.push({ npc: npc.id, npcName: npc.name, sector: npc.sector, receivedAt: this.sec[npc.sector].received, deadline: Math.floor(this.hour) + 12 });
    this.addTrust(npc.trust, 7);
    this.log(`Promised ${npc.name} more water for ${SECTORS[npc.sector].name} within 12 hours.`, 'trust');
    return true;
  }
  useTip(npc) {
    if (this.tipsUsed[npc.id]) return null;
    this.tipsUsed[npc.id] = true;
    const e = npc.tip.effect;
    if (e.demandCut) { const s = this.sec[e.demandCut.sector]; s.demandMul = e.demandCut.factor; s.demandUntil = this.hour + e.demandCut.hours; }
    if (e.forceEvent && !this.fired[e.forceEvent]) this.fireEvent(e.forceEvent);
    if (e.preventLeak) { this.leakImmuneUntil = this.hour + e.preventLeak; if (this.isActive('pipeline_leak')) this.resolveEvent('pipeline_leak'); }
    if (e.infraAll) for (const k of SECTOR_KEYS) this.sec[k].infra = clamp(this.sec[k].infra + e.infraAll);
    this.addLead({ crisis: 3 });
    this.log(`Tip from ${npc.name} acted on (high trust benefit).`, 'trust');
    return npc.tip.text;
  }

  // ------------------------------------------------------- AI advisor
  advisor() {
    const out = []; const S = this.sec;
    const name = k => SECTORS[k].name.toUpperCase();
    if (!this.started) {
      out.push({ sev: 'info', text: 'COMMANDER, the reserve is in your hands. 95 litres are allocatable; 5 are sealed for the final emergency. Total demand across the city exceeds supply by roughly 50%. There is no allocation that satisfies everyone.' });
      out.push({ sev: 'info', text: 'Hospital and Residential carry the largest human weight. Industry and Public Facilities protect the economy and emergency response.' });
      return out;
    }
    for (const k of SECTOR_KEYS) {
      const s = S[k];
      if (s.stab < THRESHOLDS.warning) out.push({ sev: 'crit', text: `COMMANDER, ${k === 'public' ? 'public facilities' : SECTORS[k].name.toLowerCase()} stability has dropped below the critical threshold (${Math.round(s.stab)}%). ${SECTORS[k].lowText}` });
      else if (s.ratio < 0.55) out.push({ sev: 'warn', text: `WARNING: Current ${SECTORS[k].name.toLowerCase()} allocation may become insufficient within the next simulation period. Supply is at ${Math.round(s.ratio * 100)}% of demand.` });
      if (s.infra < 35) out.push({ sev: 'warn', text: `${name(k)} infrastructure condition at ${Math.round(s.infra)}%. Failure risk is elevated.` });
    }
    // recommendation: move from best-supplied to worst
    const ks = [...SECTOR_KEYS].sort((a, b) => S[b].ratio - S[a].ratio);
    const best = ks[0], worst = ks[3];
    if (S[best].ratio - S[worst].ratio > 0.25 && S[best].store > 2) {
      const litres = Math.max(1, Math.round(Math.min(S[best].store * 0.3, (S[best].ratio - S[worst].ratio) * SECTORS[worst].demand * this.hoursLeft * 0.4)));
      out.push({ sev: 'rec', text: `RECOMMENDATION: ${name(best)} is supplied at ${Math.round(S[best].ratio * 100)}% while ${name(worst)} is at ${Math.round(S[worst].ratio * 100)}%. Consider reallocating about ${litres} L. Reducing an allocation will cost trust with ${TRUST_GROUPS[SECTORS[best].trust].toLowerCase()}.` });
    }
    if (this.reserve > 0.5) out.push({ sev: 'rec', text: `${Math.round(this.reserve * 10) / 10} L sits unallocated in the tanker. Unallocated water helps nobody — but it can absorb emergency requests.` });
    for (const g in this.trust) if (this.trust[g] < 30) out.push({ sev: 'warn', text: `${TRUST_GROUPS[g]} trust is low (${Math.round(this.trust[g])}). Expect hostility, refused assistance and protests.` });
    for (const a of this.active) { const ev = EVENTS[a.id]; if (ev.resolve) out.push({ sev: 'crit', text: `ACTIVE: ${ev.title}. ${ev.resolve.label} — on site, before hour ${a.until}.` }); }
    // complaint summary
    const complaints = NPCS.filter(n => ['low', 'critical'].includes(bandOf(S[n.sector].stab))).slice(0, 3).map(n => n.name.split(' ').slice(-1)[0]);
    if (complaints.length) out.push({ sev: 'info', text: `Complaints logged from ${complaints.join(', ')}. ${this.phase.label}.` });
    if (!out.length) out.push({ sev: 'ok', text: 'All sectors within tolerance. Hospital operations remain stable. Keep monitoring — conditions worsen after hour 24 and again after 48.' });
    return out;
  }

  // -------------------------------------------------------- ending evaluation
  evaluate() {
    const S = this.sec;
    const avgR = k => S[k].ratioN ? S[k].ratioSum / S[k].ratioN : 0;
    const city = this.cityStability, trust = this.avgTrust;
    const stabs = SECTOR_KEYS.map(k => S[k].stab);
    const minS = Math.min(...stabs), maxS = Math.max(...stabs);
    const avgStd = this.stdN ? this.stdSum / this.stdN : 0;
    const resolvedRatio = this.stats.events ? this.stats.resolved / Math.max(1, this.active.length + this.stats.resolved + 1) : 0.5;
    const L = this.lead;
    const comp = {
      Compassion: clamp(L.compassion + (avgR('residential') - 0.5) * 40),
      Fairness: clamp(L.fairness + (0.22 - avgStd) * 90),
      'Public responsibility': clamp(L.publicResp + (avgR('public') - 0.5) * 40),
      'Medical prioritisation': clamp(L.medical + (avgR('hospital') - 0.5) * 40),
      'Economic responsibility': clamp(L.economic + (avgR('industry') - 0.5) * 40),
      Honesty: clamp(L.honesty),
      'Crisis management': clamp(L.crisis + resolvedRatio * 20 - 5 + (city - 50) * 0.3),
    };
    const leadership = Math.round(Object.values(comp).reduce((a, b) => a + b, 0) / 7);
    let ending;
    if (city >= 70 && trust >= 62 && minS >= 50) ending = 'F';
    else if (maxS - minS >= 55 || city < 32 || trust < 30) ending = 'D';
    else if (city >= 62 && trust >= 52 && minS >= 42) ending = 'A';
    else if (this.final === 'hospital' && this.trust.medical - this.trust.residents >= 10) ending = 'B';
    else if (this.final === 'shelter' && this.trust.residents - this.trust.medical >= 10) ending = 'C';
    else ending = 'E';
    const used = WATER.total + this.discovered - this.cityWater;
    const helped = Math.round(SECTOR_KEYS.reduce((a, k) => a + SECTORS[k].population * avgR(k), 0));
    const cxr = this.cx.evaluate({ ending, city, trust });
    ending = cxr.ending;
    let info = ENDINGS[ending] || CX_ENDINGS[ending];
    if (this.cx.path === 'expose' && this.cx.broadcastDone && ['A', 'C', 'F'].includes(ending)) info = { ...info, text: info.text + ' And when the city learned about Site R-7, it learned it from you — that is the part people will remember.' };
    return { ending, info, cx: cxr, city, trust, leadership, comp, used, helped, lost: this.lost, diverted: this.diverted,
      sectors: SECTOR_KEYS.map(k => ({ k, name: SECTORS[k].name, stab: S[k].stab, infra: S[k].infra, avg: avgR(k), consumed: S[k].consumed, prod: S[k].prod })),
      decisions: this.history.filter(h => h.type === 'decision'), final: this.final, stats: this.stats, trustAll: { ...this.trust } };
  }

  finish() {
    if (this.over) return;
    this.over = true; this.hour = WATER.hoursTotal;
    this.log('72 hours complete. Generating final city survival report.', 'info');
    this.emit('end', this.evaluate());
  }

  // ------------------------------------------------------------ save game
  serialize() {
    const keys = ['hour', 'started', 'reserve', 'sealed', 'discovered', 'lost', 'diverted', 'sec', 'trust', 'lead', 'flags', 'history', 'mods', 'active', 'scheduled', 'cooldown', 'fired', 'promises', 'dilemmasDone', 'final', 'finalTriggered', 'leakImmuneUntil', 'stdSum', 'stdN', 'stats', 'tipsUsed', 'lastWholeHour'];
    const o = {}; for (const k of keys) o[k] = this[k]; o.cx = this.cx.toJSON(); return JSON.stringify(o);
  }
  load(json) {
    const o = JSON.parse(json); const cx = o.cx; delete o.cx; Object.assign(this, o); this.cx = new Conspiracy(this); this.cx.load(cx); this.over = false; this.paused = false; this.pendingDilemma = null;
    if (this.finalTriggered && !this.final) this.finalTriggered = false; // re-trigger final if saved mid-scene
  }
}
