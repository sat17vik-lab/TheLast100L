// ============================================================================
// THE HIDDEN WATER CONSPIRACY — game wiring: NPCs, conversations, locations,
// the underground facility, cinematics, broadcast, HUD/compass/screens/audio.
// Installed onto the Game class from main.js (keeps the base game untouched).
// ============================================================================
import * as THREE from 'three';
import { CX_NPCS, CX_NPC_BY_ID, EVIDENCE_BY_ID, PATHS, CX_TAGLINE } from './cxdata.js';
import { FACILITY_ORIGIN } from './cxworld.js';
import { buildHuman } from './npc.js';
import { mulberry } from './world.js';
import { SECTORS, SECTOR_KEYS } from './config.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const F = FACILITY_ORIGIN;
const $ = id => document.getElementById(id);
const SPOTS = { brooks: [101, -16.5, 2.6], elena: [24, -76.5, 0.4], reed: [40, -104.5, 0], voss: [60, 80.5, -0.3], nolan: [100, 88.2, 0.2], sarah: [-10, 8, 0.6] };
const SECTOR_OF = { brooks: 'industry', elena: 'industry', reed: 'industry', voss: 'public', nolan: 'public', sarah: 'residential' };
const LOCS = { pipeline: [V(110.6, 0, -20), 'M-7'], factory: [V(46, 0, -106), 'FACTORY'], archive: [V(104, 0, 90), 'ARCHIVE'], reservoir: [V(106, 0, -14), 'R-7'] };
const r1 = v => Math.round(v * 10) / 10;

export function installCx(Game) {
  const P = Game.prototype;

  // --------------------------------------------------------------- setup
  P.cxInit = function () {
    const W = this.world, R = mulberry(4242);
    W.cxOn = id => !!this.sim.cx.locations[id];
    this.cxNpcs = {};
    for (const def of CX_NPCS) {
      const [x, z, yaw] = SPOTS[def.id];
      const h = buildHuman(def, R); h.root.position.set(x, 0, z); h.root.rotation.y = yaw; this.scene.add(h.root);
      if (this.settings.quality !== 'high') h.root.traverse(m => { if (m.isMesh) m.castShadow = false; });
      const n = { h, def, home: V(x, 0, z), yaw, kind: 'named', cx: true, sector: SECTOR_OF[def.id] };
      this.npcs.push(n); this.cxNpcs[def.id] = n;
      W.interact({ id: 'cxnpc-' + def.id, get pos() { return n.h.root.position.clone().setY(1.5); }, r: 3, label: 'Talk to ' + def.name, key: 'cxnpc', npc: def, enabled: () => n.h.root.visible });
    }
  };

  // keep NPC placement in step with the story (Elena inside R-7, Brooks missing)
  P.cxSync = function () {
    const cx = this.sim.cx, N = this.cxNpcs; if (!N) return;
    N.brooks.h.root.visible = !cx.npc.brooks.gone;
    const e = N.elena.h.root;
    if (cx.flags.elenaInside && e.position.x < 1000) { e.position.set(F.x + 9.5, 0, F.z - 47.5); e.rotation.y = -Math.PI / 2; }
    if (!cx.flags.elenaInside && e.position.x > 1000) { const [x, z, y] = SPOTS.elena; e.position.set(x, 0, z); e.rotation.y = y; }
    const bd = this.world.blastDoor;
    if (bd && cx.flags.doorOpen && !bd.isOpen) { bd.isOpen = true; bd.target = 1; }
    if (bd && !cx.flags.doorOpen && bd.isOpen) { bd.isOpen = false; bd.target = 0; bd.open = 0; }
  };

  // ------------------------------------------------------------ helpers
  P.cxGot = function (id) {
    const cx = this.sim.cx, e = EVIDENCE_BY_ID[id];
    if (cx.evidence[id]) return false;
    cx.collect(id); return e;
  };
  P.cxInfo = function (title, sub, rows, actions = [], card) { this.openModal(() => this.ui.cxInfo(title, sub, rows, actions, card)); };
  P.cxEvidenceCard = function (id, extra = '') {
    const e = EVIDENCE_BY_ID[id];
    const fresh = !!this.cxGot(id);
    const rows = [['Location', e.loc], ['People connected', e.npcs.map(n => CX_NPC_BY_ID[n].name).join(', ')]];
    if (extra) rows.unshift(['Also', extra]);
    rows.push(['Next', 'Review and connect it on the Classified Investigation terminal (Command Centre, west wall).']);
    this.cxInfo('INVESTIGATION · EVIDENCE', e.loc, rows, [], { ...e, fresh });
  };

  // --------------------------------------------------- location actions
  P.cxAct = function (act) {
    const s = this.sim, cx = s.cx, W = this.world;
    switch (act) {
      case 'pipe': {
        this.audio.pour();
        return this.cxEvidenceCard('E01', cx.flags.pipeBurst ? 'Further along, the pipe has burst — clean water is pouring into the gutter.' : '');
      }
      case 'meter': return this.cxEvidenceCard('E02');
      case 'maint': return this.cxEvidenceCard('E03');
      case 'hatch': {
        if (cx.flags.tunnelKey || cx.flags.hatchForced) return this.cxEnterFacility();
        return this.cxInfo('MAINTENANCE TUNNEL M-7', 'A steel hatch, padlocked. Fresh scratches on the lock.', [['Key holder', 'The maintenance worker on this line, Daniel Brooks, carries the key.']], [
          { label: 'Force the padlock (the Directorate will hear of it)', fn: () => { cx.flags.hatchForced = true; cx.addSuspicion(10); cx.remember('brooks', 'hatch_forced'); this.ui.close(); this.cxEnterFacility(); } },
        ]);
      }
      case 'tanks': return this.cxEvidenceCard('E06');
      case 'office': {
        if (cx.evidence.E07 && cx.evidence.E07.status === 'destroyed') return this.cxInfo('FACTORY OFFICE', 'Ash in a metal bin. Somebody burned the ledgers.', [['Result', 'The usage records are gone. The connection will have to be proven another way (the tunnel terminal, or the archive).']]);
        return this.cxEvidenceCard('E07');
      }
      case 'archive': {
        if (!cx.flags.archiveAccess || cx.flags.archiveLocked || (cx.flags.archiveLockUntil && s.hour < cx.flags.archiveLockUntil)) return this.cxTalk(CX_NPC_BY_ID.nolan);
        return this.openModal(() => this.ui.cxArchive(d => { this.ui.alert('CLASSIFIED DOCUMENT FILED', `${d.title} (${d.cls}).`, 'info', 5000); }));
      }
      // ---- underground
      case 'tterm': return this.cxEvidenceCard('E05');
      case 'tpipe': this.audio.pour(); return this.cxInfo('PIPE M-7 — INSPECTION WINDOW', 'Water. Real, moving water, metres below a city that was told there was none.', [['Flow', 'Steady · heading east toward Riverview Enclave'], ['Source', cx.has('E05') ? 'Site R-7 (beyond the blast door)' : 'Unknown — check the inspection terminal']]);
      case 'blast': {
        if (cx.res.found) return this.cxOpenBlastDoor();
        return this.cxInfo('SITE R-7 · BLAST DOOR', 'Keypad locked. "AUTHORISED PERSONNEL — DIRECTORATE OF WATER INFRASTRUCTURE".', [['Access', cx.linked('L3') ? 'The code is held by Director Voss and the site engineer, Elena Thomas.' : 'Unknown. What is behind this door? The evidence board may tell you.']]);
      }
      case 'fexit': return this.cxExitFacility();
      case 'rescon': return this.openModal(() => this.ui.cxReservoir({ transferred: (l, d) => this.ui.alert('R-7 TRANSFER', `${r1(l)} L of purified water moved ${typeof d === 'object' ? 'covertly to ' + SECTORS[d.infra].name + ' infrastructure' : d === 'reserve' ? 'to the unallocated public reserve' : 'to ' + SECTORS[d].name}.`, 'ok', 4500) }));
      case 'quality': return this.cxEvidenceCard('E15');
      case 'records': return this.cxEvidenceCard('E16');
      case 'rtanks': return this.cxInfo('R-7 STORAGE', 'Six concrete tanks feeding the reserve pool.', [['Left in R-7', `${r1(cx.res.raw + cx.res.purified)} of 30 L`], ['Purified', `${r1(cx.res.purified)} L`], ['Transferred to the city', `${r1(cx.res.transferred)} L`], ['Lost', `${r1(cx.res.lost)} L`], ['Finite', 'Nothing refills it. When it is gone, it is gone.']]);
    }
  };

  // ------------------------------------------------ facility enter / exit
  P.cxEnterFacility = function () {
    const first = !this.sim.cx.flags.tunnelSeen;
    this.transition(() => {
      this.inside = true; this.world.setInterior(true, 'facility');
      this.player.teleport(this.world.points.facSpawn, Math.PI);
      this.sim.cx.flags.tunnelSeen = true;
    }).then(() => { if (first) this.cxCineTunnel(); });
    if (first) this.sim.cx.log('Entered Maintenance Tunnel M-7.');
  };
  P.cxExitFacility = function () {
    this.transition(() => { this.inside = false; this.world.setInterior(false); this.player.teleport(V(106, 0, -13), 0); this.save(); });
  };
  P.cxOpenBlastDoor = async function () {
    const cx = this.sim.cx, bd = this.world.blastDoor;
    cx.flags.doorOpen = true; bd.isOpen = true; bd.target = 1; this.audio.siren(0.05); this.audio.noiseBurst(2.5, 0.2, 'lowpass', 160);
    if (!cx.res.entered) { this.player.enabled = false; await new Promise(r => setTimeout(r, 1600)); await this.cxCineReservoir(); }
    cx.enterReservoir();
  };

  // ------------------------------------------------------------ cinematics
  P.cxCineTunnel = async function () {
    const A = this.audio; A.setMood('tense'); A.noiseBurst(3, 0.08, 'bandpass', 900);
    const p0 = this.player.pos.clone();
    await this.play([
      { p: [V(F.x, 2.6, F.z + 19), V(F.x, 1.8, F.z + 12)], l: [V(F.x, 1.4, F.z + 4), V(F.x, 1.2, F.z)], dur: 4.5, cap: 'Maintenance Tunnel M-7. Officially dry since 2041.' },
      { p: [V(F.x + 0.4, 1.1, F.z + 5), V(F.x + 0.6, 1.05, F.z + 3)], l: [V(F.x + 1.75, 1, F.z + 2.4), V(F.x + 1.75, 1, F.z + 1.6)], dur: 5, cap: 'Through the inspection window: water. Clean, fast, and going somewhere the city will never see it.', fn: () => A.pour() },
      { p: [V(F.x, 1.7, F.z - 4), V(F.x, 1.6, F.z - 14)], l: [V(F.x, 1.4, F.z - 22), V(F.x, 1.5, F.z - 22)], dur: 5, cap: `At the end of the tunnel, a blast door. <b>${CX_TAGLINE}</b>` },
    ]);
    this.endCine(); A.setMood('normal');
    this.player.teleport(p0, Math.PI); if (this.state === 'play') { this.player.enabled = true; this.player.requestLock(); }
  };
  P.cxCineReservoir = async function () {
    const A = this.audio; A.setMood('tense'); A.piano([57, 60, 64, 62], 1.3);
    await this.play([
      { p: [V(F.x, 1.7, F.z - 12), V(F.x, 1.8, F.z - 20)], l: [V(F.x, 2.2, F.z - 30), V(F.x, 1.6, F.z - 40)], dur: 4.5, cap: 'The blast door rises.', fn: () => { this.world.blastDoor.open = Math.max(this.world.blastDoor.open, 0.85); } },
      { p: [V(F.x - 6, 6.5, F.z - 26), V(F.x + 6, 5, F.z - 30)], l: [V(F.x, -0.5, F.z - 40), V(F.x, -0.3, F.z - 42)], dur: 6, cap: 'Site R-7. A reservoir the city was never told about. About <b>30 litres</b> of water — enough to change everything.' },
      { p: [V(F.x + 10, 2, F.z - 44), V(F.x + 11.5, 1.8, F.z - 47)], l: [V(F.x + 12, 1.8, F.z - 50.6), V(F.x + 12, 1.8, F.z - 50.6)], dur: 5, cap: 'But the purification train is dead, a pump is failing — and nothing will ever refill it.' },
    ]);
    this.endCine(); A.setMood('normal');
    this.player.teleport(V(F.x, 0, F.z - 25), Math.PI); if (this.state === 'play') { this.player.enabled = true; this.player.requestLock(); }
  };
  P.cxBroadcast = async function () {
    const s = this.sim, cx = s.cx, W = this.world, A = this.audio;
    if (!cx.broadcast()) return;
    this.cxBroadcastFx = true; A.radio(2); A.siren(0.05);
    const was = this.inside, p0 = this.player.pos.clone(), y0 = this.player.yaw;
    await this.play([
      { p: [V(O().x, 2.2, 4), V(O().x, 2.6, -2)], l: [V(O().x, 4.2, -12), V(O().x, 4.2, -12)], dur: 5, who: 'THE COMMANDER (city-wide broadcast)', cap: '"This is the Water Commander. There is something you were not told."', fn: () => { W.setInterior(true); this.inside = true; } },
      { p: [V(-24, 3, 66), V(-26, 3.4, 62)], l: [V(-24, 1.8, 74), V(-24, 2, 78)], dur: 5.5, who: 'THE COMMANDER', cap: `"${cx.count} documents, recordings and testimonies. A reservoir under the industrial district. Water sold to a private enclave and a bottling plant while you queued for cups."`, fn: () => { W.setInterior(false); this.inside = false; } },
      { p: [V(60, 4, 70), V(56, 5, 74)], l: [V(60, 2, 82), V(62, 3, 84)], dur: 5, cap: 'Outside the Municipal Corporation, people stop and listen. Then they start walking.' },
      { p: [V(0, 30, 60), V(0, 50, 110)], l: [V(0, 4, 0), V(0, 8, 0)], dur: 5, who: 'THE COMMANDER', cap: '"Every litre of R-7 is public water now. I will account for every one of them."' },
    ], { skippable: 'all' });
    this.cxBroadcastFx = false; this.endCine();
    if (was) { W.setInterior(true); this.inside = true; } else { W.setInterior(false); this.inside = false; }
    this.player.teleport(p0, y0); if (this.state === 'play') { this.player.enabled = true; this.player.requestLock(); }
    this.ui.alert('THE TRUTH IS OUT', 'Public trust surges. The Directorate is in crisis and will retaliate. R-7 water now belongs to the public reserve.', 'ok', 9000);
  };
  const O = () => ({ x: 1000 });

  // ------------------------------------------------------- comms station
  P.cxComms = function () {
    const cx = this.sim.cx, acts = [];
    if (cx.flags.interceptReady && !cx.has('E12')) acts.push({ label: 'Play the intercepted transmission', primary: true, fn: () => { this.ui.onClose = null; this.ui.close(); this.audio.radio(1.6); this.cxEvidenceCard('E12'); } });
    if (cx.flags.broadcastPending) acts.push({ label: 'START EMERGENCY BROADCAST', primary: true, fn: () => { this.ui.onClose = null; this.ui.close(); this.cxBroadcast(); } });
    acts.push({ label: 'Open the decision log', fn: () => { this.ui.onClose = null; this.ui.close(); this.openModal(() => this.ui.log()); } });
    this.cxInfo('COMMUNICATIONS STATION', 'Command frequency, city emergency broadcast and radio intercepts.', [
      ['Radio intercepts', cx.flags.interceptReady ? (cx.has('E12') ? 'Filed (E12)' : '<b class="st-warning">1 recording waiting</b>') : 'Nothing recorded'],
      ['Emergency broadcast system', cx.broadcastDone ? 'Used — the truth is public' : cx.flags.broadcastPending ? '<b class="st-warning">Armed. Evidence package ready.</b>' : 'Standby'],
    ], acts);
  };

  // ------------------------------------------------------- path decision
  P.cxChoosePath = function (id) {
    const cx = this.sim.cx; cx.choosePath(id); this.audio.confirm();
    this.ui.alert('PATH CHOSEN · ' + PATHS[id].label.toUpperCase(), cx.objective || '', id === 'expose' ? 'ok' : 'warn', 9000);
    this.afterModal();
  };

  // ------------------------------------------------------------ dialogue
  P.cxTalk = function (def) {
    const s = this.sim, cx = s.cx, n = this.cxNpcs[def.id], st = cx.npc[def.id];
    this.talkingTo = n; this.player.enabled = false; this.player.releaseLock();
    st.met = true;
    const api = {}; const bye = { label: 'Goodbye.', fn: () => this.endDialogue() };
    const say = (t, o) => api.render(t, o);
    const got = id => { const e = this.cxGot(id); if (e) this.audio.confirm(); return e; };
    const trees = {
      brooks: () => {
        const o = [];
        if (!cx.locations.pipeline) return say('Just keeping the old mains from rusting, Commander. Nothing down here but pipes.', [bye]);
        if (!cx.has('E04') && (cx.has('E01') || cx.has('E02'))) {
          o.push({ label: 'The meter on this "dead" line is spinning. Talk to me, Daniel.', fn: () => { cx.addNpc('brooks', 15); cx.remember('brooks', 'appealed');
            if (st.trust >= 55) { got('E04'); cx.flags.tunnelKey = true; say('...Fine. They pay me overtime to keep M-7 flowing at night. Orders from the Directorate. Here — the hatch key. Don\'t tell them it was me.', tree()); }
            else say('I have a family in Gandhi Nagar, Commander. I can\'t afford to be brave. Not yet.', tree()); } });
          if (!cx.flags.tunnelKey) o.push({ label: 'Hand over the key, or you\'re finished in this city.', fn: () => { cx.addNpc('brooks', -20); cx.addSuspicion(5); cx.remember('brooks', 'threatened'); cx.flags.tunnelKey = true; say('He throws the key at your feet. "Take it. You\'re no different from them." He won\'t say anything else.', tree()); } });
        } else if (!cx.has('E01')) o.push({ label: 'Where does pipe M-7 go?', fn: () => { cx.remember('brooks', 'asked_m7'); say('Nowhere. It\'s been dead since \'41. Says so on the meter.', tree()); } });
        if (!cx.knowsAbout('brooks', 'promised_family') && s.started) o.push({ label: 'I\'ll make sure Gandhi Nagar gets its share of water.', fn: () => { cx.addNpc('brooks', 10); cx.remember('brooks', 'promised_family'); say('People say that a lot. ...Thank you, Commander.', tree()); } });
        if (cx.res.found && st.trust >= 50) o.push({ label: 'Can you fix pump P2 at Site R-7?', fn: () => { const r = cx.repairPump(); say(r.ok ? 'P2? I\'ve rebuilt that pump twice. Give me four hours.' : r.msg, tree()); } });
        o.push(bye); return o;
      },
      reed: () => {
        const o = [];
        if (cx.factoryChoice) {
          const line = { expose: 'You\'ve shut me down and put four hundred people on the street. I hope your conscience keeps them fed.', deal: 'A deal is a deal, Commander. My tanks, your reserve. We understand each other.', leverage: 'You have me on a leash. Fine. Just remember — leashes work both ways.' }[cx.factoryChoice];
          return say(line, [bye]);
        }
        if (cx.flags.factoryDecisionReady) {
          o.push({ label: 'Your tanks are full and your ledgers say M-7. Explain.', fn: () => { cx.remember('reed', 'confronted'); say('Explain? The Directorate signed the contract. I didn\'t steal water, Commander — I was sold it. Four hundred jobs depend on this line.', tree()); } });
          o.push({ label: '[DECISION] Decide what happens to Reed Bottling Works', fn: () => { this.ui.closeDialogue(); this.lockModal = true; this.ui.cxFactoryDecision(id => { this.lockModal = false; cx.chooseFactory(id); this.audio.confirm(); this.ui.alert('DECISION LOGGED', 'Reed Bottling Works — ' + id.toUpperCase() + '.', 'info', 6000); this.talkingTo = null; this.afterModal(); }); } });
        } else {
          o.push({ label: 'Why are your lights still on in a water emergency?', fn: () => { cx.remember('reed', 'asked'); if (cx.has('E06')) { cx.addNpc('reed', -5); say('Strategic supply contract. Signed and stamped. If you have a problem, take it up with the Directorate.', tree()); } else say('Reed Bottling Works is a licensed strategic supplier. We\'re doing our part for the city.', tree()); } });
        }
        o.push(bye); return o;
      },
      voss: () => {
        const o = [];
        if (cx.broadcastDone) return say('You\'ve destroyed us both, Commander. I hope the city thanks you for the panic.', [bye]);
        if (cx.path === 'exploit') return say('Partner. Keep sending the water where it does us good, and keep your journalist friends away.', [bye]);
        if (cx.has('E01') && !cx.knowsAbout('voss', 'asked_m7')) o.push({ label: 'What is pipe M-7 carrying?', fn: () => { cx.remember('voss', 'asked_m7'); cx.addSuspicion(5); say('A decommissioned line. My engineers assure me. Focus on the hundred litres, Commander — leave infrastructure to people who understand it.', tree()); } });
        if ((cx.flags.vossConfront || cx.has('E11')) && !cx.has('E13')) o.push({ label: 'You were warned in 2041. You signed the transfers. [Show memo]', fn: () => { got('E13'); cx.addNpc('voss', -10); say('Yes, I knew. If I had announced it, the city would have torn the network apart in a week. Silence kept the pumps running. I protected this city from itself.', tree()); } });
        if (cx.linked('L3') && !cx.res.found) {
          o.push({ label: 'Give me the R-7 code. I\'ll be discreet.', fn: () => { if (st.trust >= 35) { cx.addNpc('voss', 10); cx.openReservoir('voss'); cx.flags.vossDiscretion = true; say('Discretion. Good. The code is R7-0412. Whatever you find down there — it stays between professionals.', tree()); } else say('Discreet? You\'ve been digging through my archive. No.', tree()); } });
          if (cx.has('E13') && cx.has('E09')) o.push({ label: 'Give me the code, or your signature goes on every screen in the city.', fn: () => { cx.addNpc('voss', -25); cx.addSuspicion(15); cx.openReservoir('voss'); say('...R7-0412. You have no idea what you\'re starting.', tree()); } });
        }
        if (!o.length) o.push({ label: 'How is the Directorate coping?', fn: () => say('The Directorate is grateful for your service, Commander. Keep doing what you\'re doing.', tree()) });
        o.push(bye); return o;
      },
      elena: () => {
        const o = [];
        if (cx.flags.elenaInside) {
          if (!cx.res.purifying && cx.res.raw > 0.01) o.push({ label: 'Restart the purification train.', fn: () => { const r = cx.startPurification(); say(r.ok ? 'Done. Two litres an hour, no more — push it harder and the membranes fail.' : r.msg, tree()); } });
          if (!cx.has('E15')) o.push({ label: 'Is this water safe?', fn: () => { got('E15'); say('Not untreated. Coliform positive, turbidity thirty-eight. Purify every litre before it goes anywhere near a person.', tree()); } });
          if (cx.res.pump !== 'ok' && !cx.res.pumpRepairUntil) o.push({ label: 'Can you repair pump P2?', fn: () => { const r = cx.repairPump(); say(r.ok ? 'I\'ll strip the bearing. Four hours.' : r.msg, tree()); } });
          o.push(bye); return o;
        }
        if (cx.res.found) { o.push({ label: 'R-7 is open. I need you to make that water safe.', fn: () => { if (st.trust >= 45) { cx.flags.elenaInside = true; cx.addNpc('elena', 10); cx.remember('elena', 'helped_inside'); say('Voss opened it for you? Be careful what you owe that man. ...I\'ll go down. Meet me in the control booth.', [bye]); } else say('After what they did to me? Find someone else.', tree()); } }); o.push(bye); return o; }
        if (cx.has('E10') || cx.has('E14')) o.push({ label: 'This R-7 status report has your signature on it.', fn: () => { cx.addNpc('elena', 20); cx.remember('elena', 'shown_report');
          if (cx.linked('L3') || cx.has('E14')) { cx.openReservoir('elena'); say('They locked me out when I objected. ...All right. I know the code, and I know how to make that water drinkable. I\'ll meet you at the blast door in tunnel M-7.', [bye]); }
          else say('I wrote that report. They buried it. If you can prove where the water is going, I\'ll help you.', tree()); } });
        else o.push({ label: 'What do you know about Site R-7?', fn: () => say(st.trust >= 60 ? 'More than I\'m allowed to. Bring me proof and I\'ll tell you the rest.' : 'Never heard of it. I fix pumps.', tree()) });
        o.push(bye); return o;
      },
      sarah: () => {
        const o = [];
        if (cx.broadcastDone) return say('You did it on live air. Whatever happens now — the city knows. I\'m with you, Commander.', [bye]);
        if (cx.knowsAbout('sarah', 'brooks_gone')) o.push({ label: 'Have you heard about Daniel Brooks?', fn: () => say('Gone. No note, no body, an emptied locker. That\'s how they do it here. Watch your back.', tree()) });
        if (cx.flags.interviewRequest && !cx.flags.interviewGiven && !cx.flags.interviewRefused) {
          o.push({ label: 'Give the interview.', fn: () => { cx.flags.interviewGiven = true; cx.addAwareness(20); cx.addSuspicion(15); cx.addNpc('sarah', 15); s.addTrust('residents', 4); s.addTrust('government', -6); say('Rolling. ...That was brave. The Directorate will have seen it within the hour.', tree()); } });
          o.push({ label: 'No comment.', fn: () => { cx.flags.interviewRefused = true; cx.addNpc('sarah', -10); say('No comment. That\'s what they all say, right before the story breaks without them.', tree()); } });
        }
        if (cx.count >= 3 && !cx.path && !cx.knowsAbout('sarah', 'shared')) o.push({ label: 'Off the record: someone is diverting water.', fn: () => { cx.remember('sarah', 'shared'); cx.addNpc('sarah', 10); cx.addAwareness(8); cx.addSuspicion(4); say('I knew it. Bring me proof, and when you\'re ready, the emergency broadcast system reaches every screen in the city.', tree()); } });
        if (cx.path === 'hide' || cx.path === 'exploit') o.push({ label: 'There\'s no story here, Sarah.', fn: () => { cx.addNpc('sarah', -8); say('Funny. That\'s exactly what Voss said.', tree()); } });
        if (!o.length) o.push({ label: 'What are people saying?', fn: () => say('That the hundred litres was a lie. That someone, somewhere, still has water. I intend to find out who.', tree()) });
        o.push(bye); return o;
      },
      nolan: () => {
        const o = [];
        const locked = cx.flags.archiveLocked || (cx.flags.archiveLockUntil && s.hour < cx.flags.archiveLockUntil);
        if (locked) return say(cx.flags.archiveLocked ? 'The Director has sealed the archive. Nobody goes in. Not even you.' : `Inquiry in progress, Commander. The archive is closed until hour ${Math.ceil(cx.flags.archiveLockUntil)}.`, [bye]);
        if (cx.flags.archiveAccess) return say('You have your ten minutes, Commander. Don\'t make me regret it.', [bye]);
        if (!cx.locations.archive) return say('Restricted government records. Authorised personnel only.', [bye]);
        o.push({ label: 'As Water Commander, I need access to the archive.', fn: () => { if (s.trust.government >= 50 && cx.suspicion < 50) { cx.flags.archiveAccess = true; cx.addNpc('nolan', 5); say('Emergency powers. Fine. Sign here — and touch nothing you don\'t need.', [bye]); } else say(s.trust.government < 50 ? 'The Directorate doesn\'t trust you, and neither do I.' : 'There\'s a lot of talk about you snooping, Commander. Request denied.', tree()); } });
        if (cx.has('E05') || cx.has('E07') || cx.has('E01')) o.push({ label: '[Show the transfer evidence] Read this, Inspector.', fn: () => { cx.flags.archiveAccess = true; cx.addSuspicion(10); cx.addNpc('nolan', 10); cx.remember('nolan', 'shown_evidence'); say('He reads it twice. "...Ten minutes. I never saw you."', [bye]); } });
        o.push(bye); return o;
      },
    };
    const tree = () => trees[def.id]();
    const opening = {
      brooks: () => st.trust < 30 ? 'What do you want now?' : 'Commander. Didn\'t expect to see you out by the mains.',
      reed: () => 'Marcus Reed. Welcome to the only factory in the city still making something.',
      voss: () => 'Commander. Director Adrian Voss, Water Infrastructure. A pleasure to finally meet the person holding our hundred litres.',
      elena: () => cx.flags.elenaInside ? 'Two years I kept this place running. Let\'s see if it still remembers me.' : 'Elena Thomas. I used to be an engineer.',
      sarah: () => 'Sarah Miller, City Live. Everyone says the hundred litres was the last of it. Do you believe that?',
      nolan: () => 'Chief Inspector Nolan, government security.',
    };
    api.start = () => say(opening[def.id](), tree());
    this.ui.cxDialogue(def, api);
  };

  // ------------------------------------------------------ per-frame update
  P.cxUpdate = function (dt) {
    const s = this.sim, cx = s.cx, W = this.world; if (!W.cx) return;
    this.cxSync();
    W.cx.pumpOn = cx.res.pump === 'ok';
    W.cx.alarmOn = W.inFacility && cx.res.entered && cx.res.pump !== 'ok';
    if (W.cx.tankGauges) { const k = (cx.res.raw + cx.res.purified) / 30; W.cx.tankGauges.forEach(g => { g.scale.y = Math.max(0.03, k); }); }
    if (W.cx.pool) W.cx.pool.visible = cx.res.raw + cx.res.purified > 0.2;
    // dripping water in the facility
    if (W.inFacility) { this.cxDripT = (this.cxDripT || 0) - dt; if (this.cxDripT < 0) { this.cxDripT = 0.9 + Math.random(); const p = W.points.facDrips[Math.floor(Math.random() * W.points.facDrips.length)]; W.emitWater(p, V(0, -0.2, 0), 8, 0.05, 0.35); } }
    // underground screens
    this.cxScrT = (this.cxScrT || 0) - dt;
    if (W.inFacility && this.cxScrT < 0) { this.cxScrT = 0.5; this.cxDrawScreens(); }
  };
  P.cxDrawScreens = function () {
    const cx = this.sim.cx, W = this.world, R = cx.res, blink = Math.sin(this.t * 5) > 0;
    const scr = (S, f) => { if (!S) return; const { ctx: c, canvas: cv, tex } = S; f(c, cv.width, cv.height); tex.needsUpdate = true; };
    scr(W.tunnelTerm, (c, w, h) => { c.fillStyle = '#02100a'; c.fillRect(0, 0, w, h); c.fillStyle = '#5fe08a'; c.font = 'bold 26px monospace'; c.fillText('M-7 FLOW MONITOR', 18, 40); c.font = '20px monospace'; ['DEST: RIVERVIEW ENCLAVE', 'BRANCH B: REED BOTTLING', 'SOURCE: R-7 · VALVE 12%', `FLOW ${blink ? '▮' : '▯'} 2.1 L/H`].forEach((t, i) => c.fillText(t, 18, 90 + i * 40)); c.fillStyle = '#9ab'; c.fillText(cx.has('E05') ? 'READOUT FILED · E05' : 'PRESS E TO READ', 18, h - 20); });
    scr(W.resScreen, (c, w, h) => { c.fillStyle = '#04101a'; c.fillRect(0, 0, w, h); c.fillStyle = '#45c6ff'; c.font = 'bold 30px Oswald, Arial'; c.fillText('SITE R-7 · RESERVE', 18, 42); const left = R.raw + R.purified;
      c.fillStyle = '#fff'; c.font = 'bold 60px Oswald, Arial'; c.fillText(`${r1(left)} L`, 18, 112); c.font = '20px Arial'; c.fillStyle = '#9ab'; c.fillText(`untreated ${r1(R.raw)} · purified ${r1(R.purified)} · out ${r1(R.transferred)} · lost ${r1(R.lost)}`, 18, 146);
      c.fillStyle = '#123'; c.fillRect(18, 166, w - 36, 22); c.fillStyle = '#c98b1e'; c.fillRect(18, 166, (w - 36) * R.raw / 30, 22); c.fillStyle = '#45c6ff'; c.fillRect(18 + (w - 36) * R.raw / 30, 166, (w - 36) * R.purified / 30, 22);
      c.font = 'bold 22px Oswald, Arial'; c.fillStyle = R.purifying ? '#5fe08a' : '#ffb547'; c.fillText(R.purifying ? 'PURIFICATION RUNNING' : 'PURIFICATION OFFLINE', 18, 226); c.fillStyle = R.pump === 'ok' ? '#5fe08a' : (blink ? '#ff4b4b' : '#902020'); c.fillText(R.pump === 'ok' ? 'PUMP P2 RUNNING' : R.pumpRepairUntil ? 'PUMP P2 · REPAIR IN PROGRESS' : 'PUMP P2 DEGRADED', 18, 258); c.fillStyle = '#9ab'; c.font = '18px Arial'; c.fillText('PRESS E · CONTROL CONSOLE', 18, h - 14); });
    scr(W.qualScreen, (c, w, h) => { c.fillStyle = '#100404'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff6a5a'; c.font = 'bold 20px Oswald, Arial'; c.fillText('WATER QUALITY', 12, 30); c.font = '17px monospace'; c.fillStyle = '#fcc'; ['TURB 38 NTU', 'COLIFORM +', R.purified > 0 ? 'TREATED: OK' : 'NOT POTABLE'].forEach((t, i) => c.fillText(t, 12, 70 + i * 34)); });
  };

  // ---------------------------------------------- HUD, compass, audio, screens
  P.cxHud = function () {
    const cx = this.sim.cx, el = $('cxObj'); if (!el) return;
    const show = !!cx.objective && this.sim.started;
    el.classList.toggle('hidden', !show);
    if (show) el.innerHTML = `<span>INVESTIGATION · ${cx.progress}%</span>${cx.objective}`;
  };
  P.cxMarks = function (mk) {
    const cx = this.sim.cx; if (!this.sim.started) return;
    const want = { pipeline: !cx.has('E01') || !cx.flags.tunnelSeen, factory: !cx.has('E06') || cx.flags.factoryDecisionReady, archive: !cx.read.DOC4, reservoir: false };
    for (const k in LOCS) if (cx.locations[k] && want[k]) mk(LOCS[k][0], '◆ ' + LOCS[k][1], '#ff6a5a');
    if (cx.flags.interviewRequest && !cx.flags.interviewGiven && !cx.flags.interviewRefused) mk(this.cxNpcs.sarah.h.root.position, '◆ SARAH', '#ff6a5a');
  };
  P.cxFlowNear = function () {
    const W = this.world, pp = this.player.pos;
    if (W.inFacility) return Math.max(0.15, 1 - pp.distanceTo(W.points.facTunnelPipe) / 14) * 0.8;
    if (!this.sim.cx.locations.pipeline || this.inside) return 0;
    return Math.max(0, 1 - pp.distanceTo(W.points.cxPipe) / 18) * 0.6;
  };
  P.investigationScreenLines = function () {
    const cx = this.sim.cx;
    if (!cx.count && !cx.flags.tipReceived) return [['NO ACTIVE CASE', '#8a9', 'bold 26px Oswald, Arial'], ['Awaiting intelligence', '#678']];
    return [[`${cx.count}/16 EVIDENCE · ${Object.keys(cx.links).length}/3 LINKS`, '#fff', 'bold 26px Oswald, Arial'], [`Suspicion ${Math.round(cx.suspicion)} · Awareness ${Math.round(cx.awareness)}`, cx.suspicion >= 60 ? '#ff8a80' : '#cde'], [cx.centralReady ? 'DECISION REQUIRED' : cx.path ? 'PATH: ' + PATHS[cx.path].label.toUpperCase() : 'Investigation open', cx.centralReady ? '#ffb547' : '#9ab']];
  };

  // ------------------------------------------------------------- sim hooks
  P.cxOnSim = function (type, d) {
    const ui = this.ui;
    if (type === 'cxEvidence') { ui.alert('EVIDENCE COLLECTED', `${d.id} · ${d.name}. Filed in the Evidence Journal (Classified Investigation terminal, Command Centre).`, 'info', 6000); this.audio.tone(880, 0.15, 0.1, 'triangle'); }
    if (type === 'cxLink') ui.alert('CONNECTION MADE · ' + d.title.toUpperCase(), d.reveal, 'ok', 9000);
    if (type === 'cxLocation') ui.alert('NEW LOCATION UNLOCKED', { pipeline: 'Pipe M-7 — Industrial District, east edge.', factory: 'Reed Bottling Works — Industrial District, south.', archive: 'Government Records Archive — Municipal annex, Public Facilities.', reservoir: 'Site R-7 — behind the blast door in Maintenance Tunnel M-7.' }[d] || d, 'info', 7000);
    if (type === 'cxCentral') { ui.alert('THE TRUTH ABOUT SITE R-7', 'You know enough. Open the Classified Investigation terminal in the Command Centre and decide: expose, exploit, or hide.', 'crit', 10000); this.audio.piano([62, 65, 69], 0.9); }
  };
}
