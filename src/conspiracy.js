// ============================================================================
// Conspiracy investigation manager — evidence, links, NPC memory, reservoir,
// conspiracy paths, government suspicion & public awareness.
// Owned by the Simulation (sim.cx) so it saves/loads and runs on sim time.
// ============================================================================
import { SECTOR_KEYS, SECTORS } from './config.js';
import { EVIDENCE, EVIDENCE_BY_ID, LINKS, DOCUMENTS, CX_NPCS, RESERVOIR } from './cxdata.js';

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const r1 = v => Math.round(v * 10) / 10;

export class Conspiracy {
  constructor(sim) { this.sim = sim; this.reset(); }
  reset() {
    this.evidence = {};        // id -> { hour, status: 'new'|'reviewed'|'linked'|'destroyed' }
    this.read = {};            // documents read
    this.links = {};           // link id -> hour
    this.locations = {};       // unlocked locations (pipeline, factory, archive, reservoir)
    this.flags = {};           // story flags
    this.npc = {}; for (const n of CX_NPCS) this.npc[n.id] = { trust: n.trust0, memory: [], met: false, gone: false };
    this.suspicion = 10;       // government suspicion of the commander
    this.awareness = 0;        // public awareness of the conspiracy
    this.factoryChoice = null;
    this.path = null;          // expose | exploit | hide
    this.objective = null;
    this.res = { found: false, entered: false, total: RESERVOIR.total, raw: RESERVOIR.total, purified: 0, transferred: 0, lost: 0, purifying: false, pump: 'degraded', pumpRepairUntil: 0, ledger: [] };
    this.broadcastDone = false; this.coverupRisk = 0; this.covert = 0;
  }
  toJSON() { const o = {}; for (const k of Object.keys(this)) if (k !== 'sim') o[k] = this[k]; return o; }
  load(o) { this.reset(); if (o) Object.assign(this, o); }

  // ---------------------------------------------------------- helpers
  has(id) { const e = this.evidence[id]; return !!e && e.status !== 'destroyed'; }
  linked(id) { return !!this.links[id]; }
  get count() { return Object.keys(this.evidence).filter(id => this.has(id)).length; }
  get progress() { // investigation progress 0..100
    const ev = this.count / EVIDENCE.length * 55, lk = Object.keys(this.links).length / LINKS.length * 20;
    return Math.round(Math.min(100, ev + lk + (this.res.found ? 10 : 0) + (this.res.entered ? 5 : 0) + (this.path ? 10 : 0)));
  }
  log(text, type = 'cx') { this.sim.log(text, type); }
  remember(npc, f) { const n = this.npc[npc]; if (n && !n.memory.includes(f)) n.memory.push(f); }
  knowsAbout(npc, f) { return this.npc[npc] && this.npc[npc].memory.includes(f); }
  addNpc(npc, d) { if (this.npc[npc]) this.npc[npc].trust = clamp(this.npc[npc].trust + d); }
  addSuspicion(d) { this.suspicion = clamp(this.suspicion + d); }
  addAwareness(d) { if (this.path === 'hide' && d > 0) d *= 0.5; this.awareness = clamp(this.awareness + d); }
  setObjective(t) { this.objective = t; this.sim.emit('cxObjective', t); }
  unlockLocation(id) { if (this.locations[id]) return; this.locations[id] = this.sim.hour; this.sim.emit('cxLocation', id); }

  collect(id, { silent = false } = {}) {
    if (this.evidence[id]) return false;
    const ev = EVIDENCE_BY_ID[id]; if (!ev) return false;
    this.evidence[id] = { hour: r1(this.sim.hour), status: 'new' };
    this.log(`EVIDENCE ${id} — ${ev.name} (${ev.loc}).`);
    // NPCs who know about this item remember that the commander found it
    for (const n of CX_NPCS) if (n.knows.includes(id)) this.remember(n.id, 'saw_' + id);
    if (ev.cat === 'document' || ev.cat === 'digital') this.addSuspicion(3);
    if (id === 'E06' && !this.evidence.E07) this.flags.recordsBurnAt = this.sim.hour + 6;
    if (!silent) this.sim.emit('cxEvidence', ev);
    this.checkProgress();
    return true;
  }
  destroy(id) { if (this.evidence[id]) return false; this.evidence[id] = { hour: r1(this.sim.hour), status: 'destroyed' }; return true; }
  review(id) { const e = this.evidence[id]; if (e && e.status === 'new') e.status = 'reviewed'; }

  // connect two evidence items on the board
  connect(a, b) {
    if (!this.has(a) || !this.has(b) || a === b) return { ok: false, msg: 'Select two different collected pieces of evidence.' };
    const L = LINKS.find(l => !this.links[l.id] && l.pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a)));
    if (!L) {
      const done = LINKS.find(l => this.links[l.id] && l.pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a)));
      return { ok: false, msg: done ? `Already connected: ${done.title}.` : 'These two do not connect — yet. Look for evidence that explains both.' };
    }
    this.links[L.id] = this.sim.hour;
    for (const id of [a, b]) this.evidence[id].status = 'linked';
    this.log(`CONNECTION — ${L.title}. ${L.reveal}`);
    const u = L.unlock || {};
    (u.locations || []).forEach(l => this.unlockLocation(l));
    (u.flags || []).forEach(f => this.flags[f] = true);
    (u.evidence || []).forEach(e => this.collect(e));
    if (u.objective) this.setObjective(u.objective);
    this.sim.emit('cxLink', L);
    return { ok: true, link: L };
  }

  readDoc(id) {
    const d = DOCUMENTS.find(x => x.id === id); if (!d || !d.req(this)) return null;
    if (!this.read[id]) { this.read[id] = this.sim.hour; this.collect(d.evidence); this.addSuspicion(4); }
    return d;
  }
  availableDocs() { return DOCUMENTS.filter(d => d.req(this)); }

  checkProgress() {
    if (this.has('E01') && !this.locations.pipeline) this.unlockLocation('pipeline');
    if (this.has('E06') && this.has('E07') && !this.flags.factoryDecisionReady && !this.factoryChoice) { this.flags.factoryDecisionReady = true; this.setObjective('Confront Marcus Reed at Reed Bottling Works about the factory\'s water.'); }
    if (this.centralReady && !this.flags.centralAnnounced) { this.flags.centralAnnounced = true; this.setObjective('Decide what to do with the truth — Classified Investigation terminal, Command Centre.'); this.sim.emit('cxCentral'); }
  }
  get centralReady() { return !this.path && this.res.entered && this.count >= 7; }

  // ------------------------------------------------------ factory choice
  chooseFactory(id) {
    if (this.factoryChoice) return;
    const s = this.sim; this.factoryChoice = id; s.flags['cx_factory_' + id] = true;
    if (id === 'expose') {
      s.addTrust('workers', -10); s.addTrust('residents', 8); s.addTrust('services', 4); s.addTrust('government', -8);
      s.sec.industry.shutdownUntil = Math.max(s.sec.industry.shutdownUntil, s.hour + 10); s.addStab('industry', -8);
      this.addNpc('reed', -45); this.addNpc('voss', -15); this.addNpc('sarah', 12); this.addSuspicion(15); this.addAwareness(18);
      this.remember('reed', 'exposed'); this.remember('voss', 'factory_exposed'); this.remember('sarah', 'factory_exposed');
      s.addLead({ honesty: 8, economic: -6 });
      this.log('DECISION — Reed Bottling Works exposed. Branch line B shut. Production collapses; the public takes notice.', 'decision');
    } else if (id === 'deal') {
      s.reserve += 4; s.discovered += 4; this.res.ledger.push({ h: r1(s.hour), what: 'Reed deal: 4 L from factory tanks to city reserve' });
      s.addTrust('government', 8); this.addNpc('reed', 25); this.addNpc('voss', 10); this.addNpc('sarah', -10); this.addNpc('brooks', -8);
      this.flags.dealHidden = true; this.remember('reed', 'deal'); this.remember('voss', 'factory_deal');
      s.addLead({ honesty: -8 }); this.coverupRisk += 20;
      this.log('DECISION — Accepted Marcus Reed\'s deal. +4 L to the reserve. The factory keeps running.', 'decision');
    } else {
      s.reserve += 2; s.discovered += 2; this.res.ledger.push({ h: r1(s.hour), what: 'Reed leverage: 2 L from factory tanks to city reserve' });
      this.addNpc('reed', -5); this.flags.reedDependent = true; this.flags.corruptSuspicion = true; this.addSuspicion(5); this.coverupRisk += 12;
      s.sec.industry.prod = Math.min(100, s.sec.industry.prod + 10); this.remember('reed', 'leverage'); this.remember('brooks', 'heard_rumours');
      s.addLead({ honesty: -5, economic: 4 });
      this.log('DECISION — Used Reed\'s secret as leverage. +2 L and the factory\'s cooperation. Rumours start.', 'decision');
    }
    this.flags.factoryDecisionReady = false;
    this.setObjective(this.linked('L1') ? 'Search the Government Records Archive for the people behind DWI/41/77.' : 'Connect the evidence on the Classified Investigation board (Command Centre).');
    this.checkProgress();
  }

  // ---------------------------------------------------------- reservoir
  openReservoir(by) {
    if (this.res.found) return;
    this.res.found = true; this.flags.openedBy = by; this.unlockLocation('reservoir');
    this.collect('E14', { silent: true });
    if (by === 'elena') { this.addNpc('elena', 20); this.remember('elena', 'helped_inside'); this.flags.elenaInside = true; }
    if (by === 'voss') { this.remember('voss', 'gave_code'); this.flags.vossOwed = true; }
    if (by === 'force') { this.addSuspicion(25); }
    this.log(`Site R-7 blast door opened${by === 'elena' ? ' by engineer Elena Thomas' : by === 'voss' ? ' with the Director\'s code' : ''}.`);
  }
  enterReservoir() { if (!this.res.entered) { this.res.entered = true; this.log('Entered Site R-7: a hidden reservoir holding ~30 L of contaminated water.'); this.checkProgress(); } }
  get qualityKnown() { return this.flags.elenaInside || this.has('E15'); }
  startPurification() {
    if (!this.flags.elenaInside) return { ok: false, msg: 'Nobody here knows how to restart the purification train. Elena Thomas, the site engineer, would.' };
    if (this.res.purifying) return { ok: false, msg: 'Purification is already running.' };
    if (this.res.raw <= 0.01) return { ok: false, msg: 'No untreated water left.' };
    this.res.purifying = true; this.log('R-7 purification train restarted (2 L per hour).'); return { ok: true };
  }
  repairPump() {
    if (this.res.pump === 'ok') return { ok: false, msg: 'Pump P2 is running.' };
    if (this.res.pumpRepairUntil) return { ok: false, msg: `Repair crew working — ready at hour ${Math.ceil(this.res.pumpRepairUntil)}.` };
    const helper = this.npc.brooks.trust >= 50 && !this.npc.brooks.gone ? 'brooks' : this.flags.elenaInside ? 'elena' : null;
    if (!helper) return { ok: false, msg: 'You need someone who knows these pumps — Daniel Brooks (trust 50+) or Elena Thomas.' };
    this.res.pumpRepairUntil = this.sim.hour + RESERVOIR.repairHours;
    this.log(`Pump P2 repair started by ${helper === 'brooks' ? 'Daniel Brooks' : 'Elena Thomas'} (ready in ${RESERVOIR.repairHours} h).`);
    return { ok: true };
  }
  // transfer purified water. dest: 'reserve' (public), sector key (exploit), or {infra: sector} (hide)
  transfer(litres, dest = 'reserve') {
    const s = this.sim, R = this.res;
    if (R.pump !== 'ok') return { ok: false, msg: 'Pump P2 is not running.' };
    litres = Math.min(litres, R.purified, RESERVOIR.batchMax);
    if (litres <= 0.01) return { ok: false, msg: 'No purified water ready to transfer.' };
    if (this.path === 'hide' && typeof dest !== 'object') return { ok: false, msg: 'You chose to hide R-7. Water can only be used covertly to prevent infrastructure failures.' };
    R.purified -= litres; R.transferred += litres;
    if (typeof dest === 'object') {
      const k = dest.infra; s.sec[k].store += litres; s.sec[k].received += litres; s.sec[k].infra = clamp(s.sec[k].infra + litres * 3); s.discovered += litres;
      this.covert += litres; this.coverupRisk += litres * 3;
      R.ledger.push({ h: r1(s.hour), what: `Covert: ${r1(litres)} L to ${SECTORS[k].name} (infrastructure)` });
      this.log(`R-7 covert transfer: ${r1(litres)} L to ${SECTORS[k].name} to prevent infrastructure failure.`, 'water');
    } else if (SECTOR_KEYS.includes(dest)) {
      s.sec[dest].store += litres; s.sec[dest].received += litres; s.discovered += litres;
      R.ledger.push({ h: r1(s.hour), what: `${r1(litres)} L direct to ${SECTORS[dest].name}` });
      this.log(`R-7 transfer: ${r1(litres)} L direct to ${SECTORS[dest].name}.`, 'water');
      if (this.path === 'exploit') this.addAwareness(3);
    } else {
      s.reserve += litres; s.discovered += litres;
      R.ledger.push({ h: r1(s.hour), what: `${r1(litres)} L to the public unallocated reserve` });
      this.log(`R-7 transfer: ${r1(litres)} L added to the unallocated city reserve.`, 'water');
      if (this.path !== 'expose') this.addAwareness(4);
    }
    return { ok: true, litres };
  }

  // ------------------------------------------------- central decision
  choosePath(id) {
    if (this.path || !this.res.entered) return;
    const s = this.sim; this.path = id; s.flags['cx_path_' + id] = true;
    if (id === 'expose') {
      this.flags.broadcastPending = true;
      this.setObjective('Broadcast the evidence from the Communications station in the Command Centre.');
    } else if (id === 'exploit') {
      s.addTrust('government', 20); this.addNpc('voss', 30); this.addNpc('reed', 15); this.addNpc('sarah', -25); this.addNpc('elena', -20);
      this.remember('voss', 'partner'); this.remember('sarah', 'suspects_commander'); this.remember('elena', 'betrayed');
      if (this.factoryChoice !== 'expose') { s.sec.industry.prod = Math.min(100, s.sec.industry.prod + 15); s.addTrust('workers', 6); }
      // Voss's men treat a batch for "your" district
      this.res.raw = Math.max(0, this.res.raw - 8); this.res.purified += 8; this.res.pump = 'ok'; this.res.pumpRepairUntil = 0;
      this.flags.archiveLocked = true; this.addSuspicion(-30); this.coverupRisk += 25;
      s.addLead({ honesty: -15, fairness: -6 });
      this.log('PATH — Secretly exploit the information. Voss treats 8 L of R-7 water for the district of your choice. You are part of the system now.', 'decision');
      this.setObjective('Send R-7 water where you choose — Site R-7 control console. Keep the arrangement quiet.');
    } else {
      s.addTrust('government', 8); this.addNpc('voss', 15); this.addNpc('sarah', -10); this.addNpc('elena', -8);
      this.remember('sarah', 'suspects_coverup'); this.remember('nolan', 'files_secured'); this.flags.filesSecured = true;
      s.addLead({ honesty: -8, crisis: 4 }); this.coverupRisk += 10;
      this.log('PATH — Hide the truth. The R-7 files are secured; the reserve is used only to prevent infrastructure failures.', 'decision');
      this.setObjective('Use R-7 quietly to shore up failing infrastructure (Site R-7 control console).');
    }
    this.sim.emit('cxPath', id);
  }
  broadcast() {
    if (this.path !== 'expose' || this.broadcastDone) return false;
    const s = this.sim; this.broadcastDone = true; this.flags.broadcastPending = false;
    s.addTrust('residents', 15); s.addTrust('medical', 8); s.addTrust('services', 10); s.addTrust('government', -30);
    if (this.factoryChoice === 'expose') s.addTrust('workers', 4); else s.addTrust('workers', -4);
    this.awareness = 100; this.suspicion = 100;
    this.addNpc('sarah', 30); this.addNpc('voss', -50); this.addNpc('elena', 15); this.addNpc('nolan', -10);
    this.remember('sarah', 'ally'); this.remember('voss', 'exposed_by_commander'); this.remember('elena', 'vindicated');
    // public cooperation: people ration voluntarily for a day
    s.sec.residential.demandMul = 0.85; s.sec.residential.demandUntil = s.hour + 24;
    s.addLead({ honesty: 15, publicResp: 8 });
    // government retaliates
    s.scheduled.push({ hour: Math.floor(s.hour) + 3, event: 'cx_crackdown' });
    s.scheduled.push({ hour: Math.floor(s.hour) + 8, event: 'cx_public_demands' });
    this.log(`BROADCAST — The commander released ${this.count} pieces of evidence to the public. The Directorate is in crisis.`, 'decision');
    this.setObjective('Hold the city together through the political crisis. Send R-7\'s purified water to the public reserve.');
    return true;
  }

  // -------------------------------------------------- hourly (sim time)
  hourly(h) {
    const R = this.res, s = this.sim;
    if (R.purifying && R.raw > 0.01) {
      const q = Math.min(R.raw, RESERVOIR.purifyRate); R.raw -= q; R.purified += q;
      if (R.raw <= 0.01) { R.purifying = false; this.log('R-7 purification complete: the whole reserve is treated.'); }
    }
    if (R.pumpRepairUntil && h >= R.pumpRepairUntil) { R.pump = 'ok'; R.pumpRepairUntil = 0; this.log('Pump P2 repaired. R-7 transfers available.'); s.emit('alert', { title: 'Pump P2 Online', text: 'Site R-7 can transfer purified water.', sev: 'ok' }); }
    // public awareness grows on its own once evidence leaks
    if (this.factoryChoice === 'expose' && this.path !== 'hide') this.addAwareness(0.4);
    if (this.flags.interviewGiven) this.addAwareness(0.5);
    // cover-ups decay into suspicion among the people who know
    if (this.path === 'hide' || this.path === 'exploit' || this.factoryChoice === 'deal') this.addNpc('sarah', -0.3);
    if (this.flags.recordsBurnAt && h >= this.flags.recordsBurnAt) { this.flags.recordsBurnAt = 0; if (!this.evidence.E07) s.fireEvent('cx_records_destroyed'); }
    // whistleblower kicks things off a few hours into the crisis
    if (s.started && h >= 5 && !this.flags.tipReceived && !s.finalTriggered) s.fireEvent('cx_whistleblower');
  }

  // ------------------------------------------------ ending integration
  evaluate(base) {
    const s = this.sim;
    const pub = (s.trust.residents + s.trust.medical + s.trust.services) / 3;
    const out = { path: this.path, evidence: this.count, progress: this.progress, gov: Math.round(s.trust.government), awareness: Math.round(this.awareness), suspicion: Math.round(this.suspicion), reservoir: { found: this.res.found, transferred: r1(this.res.transferred), remaining: r1(this.res.raw + this.res.purified) }, factory: this.factoryChoice };
    if (base.ending === 'D') return { ending: 'D', ...out };
    const minS = Math.min(...SECTOR_KEYS.map(k => s.sec[k].stab));
    if (this.path === 'expose' && this.broadcastDone && pub >= 55 && base.city >= 45 && minS >= 28 && this.count >= 8) return { ending: 'I', ...out };
    if (this.path === 'exploit' && s.trust.government >= 60 && base.city >= 40) return { ending: 'G', ...out };
    if (this.path === 'hide' && base.city >= 40 && this.awareness < 60) return { ending: 'H', ...out };
    return { ending: base.ending, ...out };
  }
}
