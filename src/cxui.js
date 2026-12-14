// ============================================================================
// CLASSIFIED INVESTIGATION — UI (dashboard, journal, documents, connection
// board, reservoir console, archive, conspiracy decisions, NPC dialogue).
// Every control here calls the real Conspiracy manager.
// ============================================================================
import { SECTORS, SECTOR_KEYS } from './config.js';
import { EVIDENCE, EVIDENCE_BY_ID, LINKS, DOCUMENTS, CX_CATEGORIES, CX_DISCOVERIES, CX_NPCS, CX_NPC_BY_ID, FACTORY_CHOICE, PATHS, RESERVOIR, CX_TAGLINE } from './cxdata.js';
import { portrait } from './portrait.js';

const $ = id => document.getElementById(id);
const r1 = v => Math.round(v * 10) / 10;
const col = v => v >= 60 ? 'var(--green)' : v >= 35 ? 'var(--amber)' : 'var(--red)';
const LOC = { pipeline: ['Secret pipeline M-7', 'Industrial District, east edge'], factory: ['Reed Bottling Works', 'Industrial District, south'], archive: ['Government Records Archive', 'Public Facilities, Municipal annex'], reservoir: ['Site R-7 reservoir', 'Beneath the Industrial District (via tunnel M-7)'] };

export function installCxUI(UI) {
  const P = UI.prototype;

  // ------------------------------------------------- the main dashboard
  P.investigation = function (tab = 'case', api = {}) {
    const cx = this.sim.cx, s = this.sim; this.cxApi = api;
    const tabs = [['case', 'CASE'], ['journal', 'EVIDENCE JOURNAL'], ['docs', 'DOCUMENTS'], ['board', 'CONNECTION BOARD'], ['reservoir', 'RESERVOIR'], ['decide', 'DECISIONS']];
    const w = this.open(`<div class="cxhead"><div><div class="cxstamp">CLASSIFIED</div><h2>CLASSIFIED INVESTIGATION</h2><div class="cxsub">CASE: THE HIDDEN WATER NETWORK · ${s.clock().text}</div></div>
      <div class="cxmeters">${meter('Investigation', cx.progress, '#45c6ff')}${meter('Gov. suspicion', cx.suspicion, '#ff6a5a')}${meter('Public awareness', cx.awareness, '#ffb547')}${meter('Gov. confidence', s.trust.government, '#9fb8ff')}</div>
      <button class="x" data-close>Close · Esc</button></div>
      <div class="cxtabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}${k === 'decide' && (cx.flags.factoryDecisionReady || cx.centralReady || cx.flags.broadcastPending) ? ' <span class="dot"></span>' : ''}${k === 'journal' && Object.values(cx.evidence).some(e => e.status === 'new') ? ' <span class="dot"></span>' : ''}</button>`).join('')}</div>
      <div id="cxBody" class="cxbody"></div>`, 'cxwin');
    w.querySelectorAll('.cxtabs button').forEach(b => b.onclick = () => { w.querySelectorAll('.cxtabs button').forEach(x => x.classList.toggle('on', x === b)); this.cxTab(b.dataset.t); });
    this.cxTab(tab);
    return w;
  };
  const meter = (l, v, c) => `<div class="cxm"><span>${l}</span><b><i style="width:${Math.round(v)}%;background:${c}"></i></b><em>${Math.round(v)}</em></div>`;

  P.cxTab = function (t) {
    const cx = this.sim.cx, s = this.sim, el = $('cxBody'); if (!el) return;
    if (t === 'case') {
      const suspects = CX_NPCS.filter(n => n.id === 'voss' ? (cx.has('E09') || cx.has('E11') || cx.has('E13')) : n.id === 'reed' ? (cx.has('E06') || cx.has('E07')) : n.id === 'nolan' ? cx.npc.nolan.met : cx.npc[n.id].met);
      const routes = [];
      if (cx.has('E01') || cx.has('E05')) routes.push(['M-7 main → Riverview Enclave (private)', cx.has('E05') ? 'confirmed' : 'suspected']);
      if (cx.has('E05') || cx.has('E07')) routes.push(['M-7 branch B → Reed Bottling Works', cx.has('E07') || cx.has('E05') ? 'confirmed' : 'suspected']);
      if (cx.linked('L3') || cx.res.found) routes.push(['Site R-7 reserve → main M-7', 'confirmed']);
      el.innerHTML = `<div class="two"><div>
        <div class="cxobj"><span>CURRENT LEAD</span>${cx.objective || (s.started ? 'No leads yet. Keep the city alive — and keep your ears open.' : 'Allocate the water first. The investigation can wait for the city.')}</div>
        <h3 class="oh">UNLOCKED LOCATIONS</h3>${Object.keys(cx.locations).length ? Object.keys(cx.locations).map(k => `<div class="cxrow"><b>${LOC[k][0]}</b><span>${LOC[k][1]}</span></div>`).join('') : '<div class="cxnone">None yet.</div>'}
        <h3 class="oh">KNOWN WATER DIVERSION ROUTES</h3>${routes.length ? routes.map(([r, st]) => `<div class="cxrow"><b>${r}</b><span class="${st === 'confirmed' ? 'st-critical' : 'st-warning'}">${st.toUpperCase()}</span></div>`).join('') : '<div class="cxnone">No diversion confirmed.</div>'}
        <h3 class="oh">RESERVOIR STATUS</h3><div class="cxrow"><b>${cx.res.found ? 'Site R-7 — located' : cx.linked('L3') ? 'Site R-7 — behind a sealed blast door' : 'Unknown'}</b><span>${cx.res.entered ? `${r1(cx.res.raw + cx.res.purified)} L left · ${r1(cx.res.transferred)} L transferred` : '—'}</span></div>
      </div><div>
        <h3 class="oh">PERSONS OF INTEREST</h3>${suspects.length ? suspects.map(n => { const st = cx.npc[n.id]; return `<div class="cxperson">${portrait(n, 46, st.trust >= 60 ? 'high' : st.trust < 30 ? 'low' : 'mid')}<div><b>${n.name}</b><span>${n.role}</span><span class="tr">Trust <b><i style="width:${st.trust}%;background:${col(st.trust)}"></i></b> ${Math.round(st.trust)}${st.gone ? ' · <span class="st-critical">MISSING</span>' : ''}</span></div></div>`; }).join('') : '<div class="cxnone">Nobody yet.</div>'}
        <h3 class="oh">AVAILABLE DECISIONS</h3>${decisionsList(cx)}
        <p class="cxtag">“${CX_TAGLINE}”</p>
      </div></div>`;
    }
    if (t === 'journal') {
      el.innerHTML = `<div class="cxj"><div class="cxlist">${EVIDENCE.map((e, i) => { const st = cx.evidence[e.id]; const ok = st && st.status !== 'destroyed';
        return `<button class="cxe ${ok ? 'got' : st ? 'lost' : ''} ${st && st.status === 'new' ? 'new' : ''}" data-e="${e.id}" ${ok ? '' : 'disabled'}><span>Evidence ${String(i + 1).padStart(2, '0')}</span><b>${ok ? e.name : st ? 'DESTROYED' : '— undiscovered —'}</b><em>${ok || st ? CX_CATEGORIES[e.cat] : ''}</em></button>`; }).join('')}</div>
        <div id="cxDet" class="cxdet"><div class="cxnone">${cx.count} of ${EVIDENCE.length} pieces of evidence collected. Select one to inspect it.</div></div></div>`;
      el.querySelectorAll('.cxe.got').forEach(b => b.onclick = () => { el.querySelectorAll('.cxe').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); this.cxEvidence(b.dataset.e); b.classList.remove('new'); });
    }
    if (t === 'docs') {
      const docs = DOCUMENTS.filter(d => cx.read[d.id]);
      el.innerHTML = docs.length ? `<div class="cxdocs">${docs.map(d => `<button data-d="${d.id}"><span class="cls">${d.cls}</span><b>${d.title}</b><span>${d.dept} · ${d.date}</span></button>`).join('')}</div>` : '<div class="cxnone">No classified documents recovered. The Government Records Archive is the place to look.</div>';
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => this.cxDoc(b.dataset.d, () => this.investigation('docs', this.cxApi)));
    }
    if (t === 'board') this.cxBoard(el);
    if (t === 'reservoir') {
      const R = cx.res;
      el.innerHTML = !cx.res.found ? `<div class="cxnone">${cx.linked('L3') ? 'Site R-7 is behind the blast door at the end of Maintenance Tunnel M-7. Elena Thomas or Director Voss can open it.' : 'Location unknown. Connect the evidence to find out where the water is coming from.'}</div>` :
        `${reservoirPanel(cx)}<h3 class="oh">WATER LEDGER — EVERY LITRE</h3><div class="log">${R.ledger.length ? [...R.ledger].reverse().map(l => `<div class="water"><span>H${String(Math.floor(l.h)).padStart(2, '0')}</span><div>${l.what}</div></div>`).join('') : '<div class="cxnone">No transfers yet.</div>'}</div><p class="cxnone">Operate the reserve from the Site R-7 control console underground.</p>`;
    }
    if (t === 'decide') {
      let h = '';
      if (cx.flags.factoryDecisionReady) h += `<div class="cxdecide"><b>Reed Bottling Works</b><p>You have enough to confront Marcus Reed. Go to the factory and talk to him.</p></div>`;
      if (cx.centralReady) h += `<div class="cxdecide big"><b>THE TRUTH ABOUT SITE R-7</b><p>You have found the other water and ${cx.count} pieces of evidence. What do you do with the truth?</p><div class="opts2">${Object.entries(PATHS).map(([k, p], i) => `<button class="opt ${'abc'[i]}" data-p="${k}"><span class="l">${'ABC'[i]} · ${p.label}</span><span class="s">${p.sub}</span></button>`).join('')}</div></div>`;
      else if (!cx.path) h += `<div class="cxdecide"><b>The central decision</b><p>Locked. Requires: entering Site R-7 ${cx.res.entered ? '✓' : '✗'} and at least 7 pieces of evidence (${cx.count}/7).</p></div>`;
      if (cx.path) h += `<div class="cxdecide"><b>Chosen path: ${PATHS[cx.path].label}</b><p>${cx.path === 'expose' ? (cx.broadcastDone ? 'The truth is out. Hold the city together and send R-7 water to the public reserve.' : 'Go to the Communications station and start the emergency broadcast.') : cx.path === 'exploit' ? 'You and Voss have an arrangement. Send R-7 water where it buys you the most.' : 'The files are locked away. Use R-7 only to prevent infrastructure failures.'}</p></div>`;
      if (cx.factoryChoice) h += `<div class="cxdecide"><b>Factory decision</b><p>${FACTORY_CHOICE.options.find(o => o.id === cx.factoryChoice).label}.</p></div>`;
      el.innerHTML = h || '<div class="cxnone">No decisions available yet.</div>';
      el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const id = b.dataset.p; this.close(); this.cxApi.choosePath && this.cxApi.choosePath(id); });
    }
  };
  const decisionsList = cx => {
    const out = [];
    if (cx.flags.factoryDecisionReady) out.push('Confront Marcus Reed about the factory (Reed Bottling Works).');
    if (cx.centralReady) out.push('<b style="color:var(--amber)">The truth about R-7: expose, exploit or hide it (Decisions tab).</b>');
    if (cx.flags.broadcastPending) out.push('<b style="color:var(--amber)">Emergency broadcast ready at the Communications station.</b>');
    if (cx.flags.interceptReady && !cx.has('E12')) out.push('An intercepted transmission is waiting at the Communications station.');
    if (cx.flags.interviewRequest && !cx.flags.interviewGiven && !cx.flags.interviewRefused) out.push('Sarah Miller wants an interview (central plaza).');
    return out.length ? out.map(x => `<div class="cxrow"><b>${x}</b></div>`).join('') : '<div class="cxnone">None right now.</div>';
  };
  const reservoirPanel = cx => {
    const R = cx.res, left = R.raw + R.purified;
    return `<div class="cxres"><div><b>${r1(left)} L</b><span>left in R-7 (of ${RESERVOIR.total})</span></div><div><b>${r1(R.raw)} L</b><span>${cx.qualityKnown ? 'untreated · contaminated' : 'quality unknown'}</span></div><div><b style="color:#7fdcff">${r1(R.purified)} L</b><span>purified, ready</span></div><div><b>${r1(R.transferred)} L</b><span>transferred to the city</span></div><div><b>${r1(R.lost)} L</b><span>lost</span></div></div>
      <div class="cxrow"><b>Purification train</b><span class="${R.purifying ? 'st-stable' : 'st-warning'}">${R.purifying ? `RUNNING · ${RESERVOIR.purifyRate} L/h` : R.raw <= 0.01 ? 'COMPLETE' : 'OFFLINE'}</span></div>
      <div class="cxrow"><b>Pump P2</b><span class="${R.pump === 'ok' ? 'st-stable' : 'st-critical'}">${R.pump === 'ok' ? 'RUNNING' : R.pumpRepairUntil ? `REPAIR UNTIL H${Math.ceil(R.pumpRepairUntil)}` : 'DEGRADED'}</span></div>`;
  };

  P.cxEvidence = function (id) {
    const cx = this.sim.cx, e = EVIDENCE_BY_ID[id], st = cx.evidence[id]; cx.review(id);
    const links = LINKS.filter(l => l.pairs.some(p => p.includes(id)));
    $('cxDet').innerHTML = `<div class="cxcard"><div class="cxid">${e.id} · ${CX_CATEGORIES[e.cat].toUpperCase()} · IMPORTANCE ${'●'.repeat(e.imp)}${'○'.repeat(3 - e.imp)}</div><h3>${e.name}</h3><p>${e.desc}</p>
      <div class="kv"><span>Location</span><b>${e.loc}</b><span>Discovered</span><b>Hour ${Math.floor(st.hour)} (${this.sim.clock.call({ hour: st.hour }).text})</b><span>Status</span><b>${st.status.toUpperCase()}</b><span>Related people</span><b>${e.npcs.map(n => CX_NPC_BY_ID[n].name).join(', ')}</b><span>Related discoveries</span><b>${e.disc.map(d => CX_DISCOVERIES[d]).join(' · ')}</b><span>Connections</span><b>${links.map(l => cx.linked(l.id) ? l.title : '???').join(' · ') || '—'}</b></div></div>`;
  };

  // ------------------------------------------- connection board
  P.cxBoard = function (el) {
    const cx = this.sim.cx; const got = EVIDENCE.filter(e => cx.has(e.id));
    const pos = {}; const cols = { physical: 0, infrastructure: 1, usage: 2, digital: 3, document: 4, testimony: 5 }; const cnt = {};
    for (const e of got) { const c = cols[e.cat]; cnt[c] = (cnt[c] || 0) + 1; pos[e.id] = [80 + c * 150, 40 + cnt[c] * 70]; }
    const done = LINKS.filter(l => cx.linked(l.id));
    const lines = done.flatMap(l => l.pairs.filter(([a, b]) => pos[a] && pos[b]).map(([a, b]) => `<line x1="${pos[a][0]}" y1="${pos[a][1]}" x2="${pos[b][0]}" y2="${pos[b][1]}" stroke="#ff4b4b" stroke-width="3" stroke-dasharray="2 0"/>`)).join('');
    let sel = [];
    el.innerHTML = `<div class="cxboardw"><svg viewBox="0 0 900 400" class="cxboard"><rect width="900" height="400" fill="#2a2118"/>
      ${Object.entries(cols).map(([k, c]) => `<text x="${80 + c * 150}" y="30" text-anchor="middle" fill="#d9c7a5" font-size="12" font-family="Oswald">${CX_CATEGORIES[k].toUpperCase()}</text>`).join('')}
      ${lines}
      ${got.map(e => `<g class="cxn" data-e="${e.id}" transform="translate(${pos[e.id][0]},${pos[e.id][1]})"><rect x="-64" y="-24" width="128" height="48" rx="3" fill="#f3ead6" stroke="#8a6a3a"/><circle cy="-24" r="5" fill="#c62828"/><text y="-6" text-anchor="middle" font-size="11" font-weight="700" fill="#5a2a1a">${e.id}</text><text y="10" text-anchor="middle" font-size="10.5" fill="#222">${e.name.length > 22 ? e.name.slice(0, 21) + '…' : e.name}</text></g>`).join('')}
      ${!got.length ? '<text x="450" y="200" text-anchor="middle" fill="#d9c7a5" font-size="16">No evidence pinned yet.</text>' : ''}</svg>
      <div class="cxbside"><h3 class="oh">CONNECT EVIDENCE</h3><p class="cxnone">Select two cards that explain each other, then connect them to unlock new leads.</p><div id="cxSel" class="cxsel">Nothing selected.</div><button class="go" id="cxConnect" disabled>Connect</button><div id="cxMsg" class="warnline"></div>
      <h3 class="oh">CONNECTIONS</h3>${LINKS.map(l => `<div class="cxrow"><b>${cx.linked(l.id) ? l.title : '? ? ?'}</b><span>${cx.linked(l.id) ? 'MADE' : 'open'}</span></div>`).join('')}</div></div>`;
    const upd = () => { $('cxSel').innerHTML = sel.length ? sel.map(id => `<b>${id}</b> ${EVIDENCE_BY_ID[id].name}`).join('<br>') : 'Nothing selected.'; $('cxConnect').disabled = sel.length !== 2; el.querySelectorAll('.cxn').forEach(n => n.classList.toggle('sel', sel.includes(n.dataset.e))); };
    el.querySelectorAll('.cxn').forEach(n => n.onclick = () => { const id = n.dataset.e; sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel.slice(-1), id]; this.audio.click(); upd(); });
    $('cxConnect').onclick = () => {
      const r = cx.connect(sel[0], sel[1]);
      if (!r.ok) { $('cxMsg').textContent = r.msg; this.audio.deny(); return; }
      this.audio.confirm(); this.cxTab('board'); $('cxMsg').style.color = 'var(--green)'; $('cxMsg').innerHTML = `<b>${r.link.title}.</b> ${r.link.reveal}`;
    };
  };

  // field info window (stacked rows, wide text) and evidence pick-up card
  P.cxInfo = function (title, sub, rows, actions = [], card = null) {
    const w = this.open(`${this.head(title, sub)}${card ? `<div class="cxcard" style="max-width:640px;margin-bottom:10px"><div class="cxid">${card.id} · ${CX_CATEGORIES[card.cat].toUpperCase()} · ${card.fresh ? 'NEW EVIDENCE FILED' : 'ALREADY IN YOUR JOURNAL'}</div><h3>${card.name}</h3><p>${card.desc}</p></div>` : ''}
      <div class="cxstack">${rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>
      ${actions.length ? `<div class="actions" style="justify-content:flex-start">${actions.map((a, i) => `<button class="${a.primary ? 'go' : ''}" data-a="${i}">${a.label}</button>`).join('')}</div>` : ''}`, 'cxinfo');
    w.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = actions[+b.dataset.a]; this.close(); a.fn(); });
    return w;
  };

  // pins on the city map for unlocked investigation locations
  P.cxPins = function () {
    const cx = this.sim.cx; const L = { pipeline: [110, -20, 'PIPE M-7'], factory: [40, -112, 'REED BOTTLING'], archive: [104, 98, 'ARCHIVE'], reservoir: [106, -16, 'SITE R-7'] };
    return Object.keys(cx.locations).map(k => { const [x, z, n] = L[k]; const px = 300 + x / 128 * 270, pz = 300 + z / 128 * 270; return `<g transform="translate(${px},${pz})" style="pointer-events:none"><path d="M0 -14 L8 0 L0 14 L-8 0Z" fill="#ff4b4b" stroke="#fff" stroke-width="1.5"/><text y="-18" text-anchor="middle" fill="#ffd0c8" font-family="Oswald" font-size="11">${n}</text></g>`; }).join('');
  };

  // ----------------------------------------------- document viewer
  P.cxDoc = function (id, back) {
    const d = DOCUMENTS.find(x => x.id === id);
    const w = this.open(`<div class="cxpaper"><div class="cxpstamp">${d.cls}</div><div class="cxpmeta"><b>${d.dept.toUpperCase()}</b><span>Ref. ${d.id} · ${d.date}</span><span>Author: ${d.author}</span><span>Evidence class: ${CX_CATEGORIES[EVIDENCE_BY_ID[d.evidence].cat]}</span></div>
      <h2>${d.title}</h2>${d.body.map(p => `<p>${p}</p>`).join('')}
      <div class="cxpfoot">Connected to: ${EVIDENCE_BY_ID[d.evidence].disc.map(x => CX_DISCOVERIES[x]).join(' · ')}</div></div>
      <div class="actions" style="margin-top:12px">${back ? '<button id="cxBack">Back</button>' : ''}<button data-close>Close</button></div>`, 'cxdocw');
    this.audio.noiseBurst && this.audio.noiseBurst(0.25, 0.08, 'highpass', 3000);
    if (back) $('cxBack').onclick = back;
    return w;
  };

  // -------------------------------------------------- the archive
  P.cxArchive = function (onRead) {
    const cx = this.sim.cx;
    const w = this.open(`${this.head('GOVERNMENT RECORDS ARCHIVE', 'Restricted. Each drawer is filed by reference. Read one to file it as evidence.')}
      <div class="cxdocs">${DOCUMENTS.map(d => { const ok = d.req(cx); return `<button data-d="${d.id}" ${ok ? '' : 'disabled'} class="${cx.read[d.id] ? 'read' : ''}"><span class="cls">${ok ? d.cls : 'SEALED'}</span><b>${ok ? d.title : 'Drawer ' + d.id.slice(-1) + ' — cross-reference needed'}</b><span>${ok ? d.dept + ' · ' + d.date : hint(d.id)}</span></button>`; }).join('')}</div>`);
    w.querySelectorAll('[data-d]:not([disabled])').forEach(b => b.onclick = () => { const d = cx.readDoc(b.dataset.d); if (!d) return; onRead && onRead(d); this.cxDoc(d.id, () => this.cxArchive(onRead)); });
  };
  const hint = id => ({ DOC2: 'You need a transfer reference or proof of the hidden network to know what to ask for.', DOC3: 'Requires order DWI/41/77 and proof of where the water comes from.', DOC4: 'Requires the drought assessment and the R-7 status report.' })[id] || '';

  // --------------------------------------------- reservoir console
  P.cxReservoir = function (api) {
    const cx = this.sim.cx, R = cx.res;
    const dests = cx.path === 'hide' ? SECTOR_KEYS.map(k => [`infra:${k}`, `${SECTORS[k].name} infrastructure (covert)`]) :
      cx.path === 'exploit' ? SECTOR_KEYS.map(k => [k, `${SECTORS[k].name} (direct)`]).concat([['reserve', 'Public unallocated reserve']]) : [['reserve', 'Public unallocated reserve (Water Allocation Console)']];
    const w = this.open(`${this.head('SITE R-7 · CONTROL CONSOLE', 'A finite, hidden reserve. Tracked separately from the original 100 litres.')}
      ${reservoirPanel(cx)}
      <div class="cxbtns"><button id="rPur">Restart purification</button><button id="rPump">Repair pump P2</button></div>
      <h3 class="oh">TRANSFER PURIFIED WATER</h3>
      <div class="cxtx"><select id="rDest">${dests.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      <input type="range" id="rAmt" min="1" max="${RESERVOIR.batchMax}" step="0.5" value="${Math.min(RESERVOIR.batchMax, Math.max(1, Math.floor(R.purified)))}"><b id="rAmtV"></b> L<button class="go" id="rGo">Transfer</button></div>
      <div id="rMsg" class="warnline"></div>
      <p class="cxnone">${!cx.qualityKnown ? 'Water quality sensors are offline. Without the site engineer you cannot tell if this water is safe.' : 'Untreated water is contaminated and cannot be pumped into the city. Purify it first.'} Pump P2 moves at most ${RESERVOIR.batchMax} L per transfer.</p>`);
    const amt = $('rAmt'), lbl = $('rAmtV'); const sync = () => lbl.textContent = amt.value; amt.oninput = sync; sync();
    const msg = (r, ok) => { $('rMsg').style.color = ok ? 'var(--green)' : 'var(--amber)'; $('rMsg').textContent = r; };
    $('rPur').onclick = () => { const r = cx.startPurification(); r.ok ? (this.audio.confirm(), this.cxReservoir(api)) : (this.audio.deny(), msg(r.msg)); };
    $('rPump').onclick = () => { const r = cx.repairPump(); r.ok ? (this.audio.confirm(), this.cxReservoir(api)) : (this.audio.deny(), msg(r.msg)); };
    $('rGo').onclick = () => { const v = $('rDest').value; const dest = v.startsWith('infra:') ? { infra: v.slice(6) } : v; const r = cx.transfer(+amt.value, dest); if (!r.ok) { this.audio.deny(); return msg(r.msg); } this.audio.pour(); api && api.transferred && api.transferred(r.litres, dest); this.cxReservoir(api); msg(`${r.litres} L transferred.`, true); };
    return w;
  };

  // --------------------------------------- factory decision (Discovery 3)
  P.cxFactoryDecision = function (onPick) {
    const reed = CX_NPC_BY_ID.reed;
    const w = this.open(`<div class="eyebrow">INVESTIGATION · DISCOVERY 3</div><h2>${FACTORY_CHOICE.title}</h2><div class="desc">${FACTORY_CHOICE.desc}</div>
      <div class="who"><div>${portrait(reed, 64, 'mid')}<span><b>${reed.name}</b><br><span style="color:#c9b0aa">${reed.role}</span></span></div></div>
      <div class="opts2">${FACTORY_CHOICE.options.map((o, i) => `<button class="opt ${'abc'[i]}" data-i="${i}"><span class="l">${'ABC'[i]} · ${o.label}</span><span class="s">${o.sub}</span></button>`).join('')}</div>`, 'dec');
    w.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const o = FACTORY_CHOICE.options[+b.dataset.i]; this.modalOpen = false; $('modal').classList.add('hidden'); onPick(o.id); });
  };

  // ----------------------------------------- dialogue for the six new NPCs
  P.cxDialogue = function (npc, api) {
    const el = $('dlg'); el.classList.remove('hidden'); this.dlgOpen = true;
    const render = (text, opts) => {
      const st = this.sim.cx.npc[npc.id];
      el.innerHTML = `${portrait(npc, 110, st.trust >= 60 ? 'high' : st.trust < 30 ? 'low' : 'mid')}<div><div class="nm">${npc.name}</div><div class="role">${npc.role}</div>
        <div class="meta"><span class="pill" style="background:#3a1a1a">INVESTIGATION</span><span class="tr">Trust <b><i style="width:${st.trust}%;background:${col(st.trust)}"></i></b> ${Math.round(st.trust)}</span><span style="color:var(--mute)">${npc.personality}</span></div>
        <div class="txt" id="dtxt"></div><div class="opts">${opts.map((o, i) => `<button data-i="${i}"><b>${i + 1}</b>${o.label}</button>`).join('')}</div></div>`;
      const t = $('dtxt'); let i = 0; clearInterval(this.tw);
      this.tw = setInterval(() => { i += 2; t.textContent = '“' + text.slice(0, i) + (i >= text.length ? '”' : ''); if (i >= text.length) clearInterval(this.tw); }, 14);
      el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => opts[+b.dataset.i].fn());
      this.dlgOpts = opts;
      setTimeout(() => el.querySelector('button')?.focus({ preventScroll: true }), 30);
    };
    api.render = render; api.start();
  };

  // ------------------------------------- conspiracy path decision modal
  P.cxPathDecision = function (onPick) {
    const cx = this.sim.cx;
    const w = this.open(`<div class="eyebrow">CLASSIFIED · THE CENTRAL DECISION</div><h2>What do you do with the truth?</h2><div class="desc">Beneath the industrial district, Site R-7 holds the water the city was told did not exist. You hold ${cx.count} pieces of evidence. There is no correct answer — only the city you leave behind.</div>
      <div class="opts2">${Object.entries(PATHS).map(([k, p], i) => `<button class="opt ${'abc'[i]}" data-p="${k}"><span class="l">${'ABC'[i]} · ${p.label}</span><span class="s">${p.sub}</span></button>`).join('')}</div>`, 'dec');
    w.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { this.modalOpen = false; $('modal').classList.add('hidden'); onPick(b.dataset.p); });
  };
}
