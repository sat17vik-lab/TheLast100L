// ============================================================================
// UI layer — reads simulation state, never owns gameplay logic.
// ============================================================================
import { SECTORS, SECTOR_KEYS, TRUST_GROUPS, NPCS, EVENTS, WATER, FINAL_MESSAGE } from './config.js';
import { SAVE_MESSAGE } from './epilogue.js';
import { statusOf, bandOf } from './sim.js';
import { portrait, advisorPortrait } from './portrait.js';
import { cityPanel, aquaWarnings } from './citypanel.js';

const $ = id => document.getElementById(id);
const r1 = v => Math.round(v * 10) / 10;
const pct = v => Math.round(v) + '%';
const col = s => s >= 60 ? 'var(--green)' : s >= 35 ? 'var(--amber)' : 'var(--red)';
const ICON = {
  hospital: '<svg width="16" height="16" viewBox="0 0 16 16"><rect x="6" y="1" width="4" height="14" fill="currentColor"/><rect x="1" y="6" width="14" height="4" fill="currentColor"/></svg>',
  residential: '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M1 8 L8 1 L15 8 L13 8 L13 15 L3 15 L3 8Z" fill="currentColor"/></svg>',
  industry: '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M1 15 V7 L5 9 V7 L9 9 V2 H12 V15Z" fill="currentColor"/></svg>',
  public: '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 1 L15 5 H1Z M2 6 H14 V7 H2Z M3 8 H5 V13 H3Z M7 8 H9 V13 H7Z M11 8 H13 V13 H11Z M1 14 H15 V15 H1Z" fill="currentColor"/></svg>',
};
export { ICON };

export class UI {
  constructor(sim, audio) {
    this.sim = sim; this.audio = audio;
    this.modalOpen = false; this.onClose = null;
    $('sectors').innerHTML = SECTOR_KEYS.map(k => `<div class="s"><span style="color:${SECTORS[k].color}">${SECTORS[k].name}</span><b><i id="hs-${k}"></i></b><span id="hv-${k}">-</span></div>`).join('');
    document.querySelectorAll('#speed button').forEach(b => b.onclick = () => this.onSpeed && this.onSpeed(+b.dataset.s));
    document.addEventListener('click', e => { if (e.target.closest('button')) audio.click(); });
  }

  // ---------------------------------------------------------------- HUD
  hud(ctx) {
    const s = this.sim;
    const total = s.cityWater;
    $('wBig').innerHTML = `${r1(total)}<small>L in the city</small>`;
    const seg = SECTOR_KEYS.map(k => `<i style="width:${s.sec[k].store}%;background:${SECTORS[k].color}"></i>`).join('') + `<i style="width:${s.reserve}%;background:#cfd8de"></i><i style="width:${s.sealed}%;background:#ff2a2a"></i>`;
    $('wBar').innerHTML = seg;
    $('wUn').textContent = `Allocated ${r1(s.totalStored)} L · Unallocated ${r1(s.reserve)} L`;
    $('wSeal').textContent = s.sealed > 0 ? `Sealed ${s.sealed} L` : 'Seal broken';
    for (const k of SECTOR_KEYS) { const st = s.sec[k].stab; const e = $('hs-' + k); e.style.width = st + '%'; e.style.background = col(st); $('hv-' + k).textContent = pct(st); }
    const c = s.clock(); $('ctime').textContent = c.text;
    $('cleft').textContent = !s.started ? 'CLOCK STARTS ON ALLOCATION' : ctx.held ? 'CLOCK HELD · DIALOGUE' : ctx.speed === 0 ? `PAUSED · ${Math.ceil(s.hoursLeft)}H LEFT` : `${Math.ceil(s.hoursLeft)}H REMAINING · ${ctx.speed}×`;
    document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === ctx.speed));
    $('district').textContent = ctx.district ? ctx.district.toUpperCase() : '';
  }
  compass(yaw, markers) {
    // yaw: 0 = facing -z (north). pixels per radian
    const ppr = 160, w = $('compass').clientWidth;
    const heads = [['N', 0], ['NE', -Math.PI / 4], ['E', -Math.PI / 2], ['SE', -3 * Math.PI / 4], ['S', Math.PI], ['SW', 3 * Math.PI / 4], ['W', Math.PI / 2], ['NW', Math.PI / 4]];
    let html = '';
    const place = (ang, inner, cls = '', style = '') => {
      let d = ang - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const x = w / 2 - d * ppr; if (x < -30 || x > w + 30) return;
      html += `<span class="${cls}" style="left:${x}px;${style}">${inner}</span>`;
    };
    for (const [n, a] of heads) place(a, n);
    for (const m of markers) place(m.ang, m.label, 'm', `background:${m.color}`);
    $('cstrip').innerHTML = html;
  }
  objective(t) { $('objTxt').textContent = t; }
  prompt(p) { const e = $('prompt'); if (!p) { e.classList.add('hidden'); return; } e.classList.remove('hidden'); e.innerHTML = `<kbd>E</kbd> ${p}`; }
  hint(t) { $('hint').textContent = t || ''; }
  bark(name, text) {
    const b = $('bark'); b.innerHTML = name ? `<b>${name}:</b> ${text}` : text; b.style.opacity = 1;
    clearTimeout(this.barkT); this.barkT = setTimeout(() => b.style.opacity = 0, 4200);
  }
  alert(title, text, sev = 'warn', dur = 7000) {
    const a = document.createElement('div'); a.className = 'alert box ' + sev; a.innerHTML = `<h4>${title}</h4><p>${text}</p>`;
    const box = $('alerts'); box.prepend(a); while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => { a.style.transition = 'opacity .6s'; a.style.opacity = 0; setTimeout(() => a.remove(), 700); }, dur);
    this.audio.alert(sev);
  }

  // -------------------------------------------------------------- modal
  open(html, cls = '', onClose = null) {
    const w = $('win'); w.className = 'win ' + cls; w.innerHTML = html; $('modal').classList.remove('hidden');
    this.modalOpen = true; this.onClose = onClose;
    w.querySelectorAll('[data-close]').forEach(b => b.onclick = () => this.close());
    const f = w.querySelector('button:not(.x)'); if (f && !cls.includes('dec')) setTimeout(() => f.focus({ preventScroll: true }), 50); else if (document.activeElement) document.activeElement.blur();
    return w;
  }
  close() {
    if (!this.modalOpen) return; $('modal').classList.add('hidden'); this.modalOpen = false;
    const cb = this.onClose; this.onClose = null; cb && cb();
  }
  head(title, sub = '') { return `<div class="whead"><div><h2>${title}</h2>${sub ? `<div style="color:var(--mute);font-size:13px">${sub}</div>` : ''}</div><button class="x" data-close>Close · Esc</button></div>`; }

  // playful isometric City Control Panel (control room terminal + monitor)
  cityPanel(onApply, opts) { return cityPanel(this, onApply, opts); }

  // --------------------------------------------- water allocation dashboard
  dashboard(onApply) {
    const s = this.sim, avail = s.available;
    const vals = {}; for (const k of SECTOR_KEYS) vals[k] = Math.round(s.sec[k].store * 10) / 10;
    const orig = { ...vals };
    const hl = Math.max(1, s.hoursLeft);
    const first = !s.started;
    this.fcHtml = null;
    const w = this.open(`${this.head('WATER ALLOCATION DASHBOARD', `${s.clock().text} · ${first ? 'Initial distribution' : 'Redistribution of unconsumed water'} · Total reserve 100 L`)}
      <div class="dash"><div>
        <div class="alloc">${SECTOR_KEYS.map(k => `<div class="arow" data-k="${k}">
          <div class="nm" style="color:${SECTORS[k].color}">${ICON[k]}<span style="color:#fff">${SECTORS[k].name}</span></div>
          <input type="range" min="0" max="${Math.ceil(avail)}" step="0.5" value="${vals[k]}" id="r-${k}" aria-label="${SECTORS[k].name} litres">
          <div class="num"><button data-d="-1" data-k="${k}" aria-label="minus">−</button><input id="n-${k}" inputmode="decimal" value="${vals[k]}"><span>L</span><button data-d="1" data-k="${k}" aria-label="plus">+</button></div>
          <div class="sub" id="sub-${k}"></div></div>`).join('')}</div>
        <div class="totals"><div class="tot"><b id="tAlloc">0 L</b><span>Total allocated</span></div><div class="tot"><b id="tRem" style="color:var(--acc)">0 L</b><span>Remaining to allocate</span></div><div class="tot"><b style="color:#ff6a5a">${s.sealed} L</b><span>Sealed · Protocol 72-5</span></div></div>
        <div class="warnline" id="warn"></div><div class="fc" id="fcNote"></div>
        <div class="actions"><button id="bReset">Reset</button><button class="go" id="bConfirm">Confirm Allocation</button></div>
      </div>
      <div class="side">
        <div class="gauge"><svg viewBox="0 0 200 118" width="230"><path d="M20 105 A80 80 0 0 1 180 105" stroke="#1c2630" stroke-width="16" fill="none"/><path id="gArc" d="M20 105 A80 80 0 0 1 180 105" stroke="var(--green)" stroke-width="16" fill="none" stroke-dasharray="251" stroke-dashoffset="251"/><text x="100" y="92" text-anchor="middle" fill="#fff" font-family="Oswald" font-size="34" font-weight="700" id="gTxt">0%</text><text x="100" y="112" text-anchor="middle" fill="#8fa1b0" font-size="11">projected city stability</text></svg></div>
        <h3>SECTOR STABILITY (NOW)</h3>
        ${SECTOR_KEYS.map(k => `<div class="sbar"><span>${SECTORS[k].name}</span><b><i style="width:${s.sec[k].stab}%;background:${col(s.sec[k].stab)}"></i></b><span class="st-${statusOf(s.sec[k].stab)}">${pct(s.sec[k].stab)}</span></div>`).join('')}
        <h3>POPULATION IMPACT</h3><div id="pop" style="font-size:13px;color:#c9d4dc"></div>
        <h3>EMERGENCY REQUESTS</h3>
        ${s.active.length ? s.active.map(a => `<div class="req"><b>${EVENTS[a.id].title}</b> — ${EVENTS[a.id].resolve ? EVENTS[a.id].resolve.label + ' (on site)' : 'ongoing'}</div>`).join('') : '<div style="font-size:13px;color:var(--mute)">No active emergencies.</div>'}
        ${first ? '<p style="font-size:12.5px;color:var(--mute);margin-top:14px">Demand across the city is ~150 L over 72 hours. You have 95 L to distribute. Water is rationed evenly over the remaining hours; supply below demand lowers stability and erodes trust.</p>' : '<p style="font-size:12.5px;color:var(--mute);margin-top:14px">You can redistribute water that sectors have not yet consumed. Taking water away from a sector costs trust with its people.</p>'}
      </div></div>`);
    const update = (src) => {
      let sum = 0; for (const k of SECTOR_KEYS) sum += vals[k];
      const rem = avail - sum;
      $('tAlloc').textContent = r1(sum) + ' L'; $('tRem').textContent = r1(Math.max(0, rem)) + ' L';
      let proj = 0, helped = 0;
      for (const k of SECTOR_KEYS) {
        const d = SECTORS[k].demand * s.sec[k].demandMul; const ratio = Math.min(1, (vals[k] / hl) / d);
        const target = Math.max(0, Math.min(100, 10 + 82 * Math.pow(ratio, 0.85) + (s.trust[SECTORS[k].trust] - 50) * 0.16 + (s.sec[k].infra - 60) * 0.12 + s.phase.mod));
        proj += target * SECTORS[k].weight; helped += SECTORS[k].population * ratio;
        const delta = vals[k] - orig[k];
        $('sub-' + k).innerHTML = `<span>Supply <b style="color:${col(ratio * 100)}">${Math.round(ratio * 100)}%</b> of demand</span><span>${r1(vals[k] / hl)} L/h of ${r1(d)} needed</span><span>Infra ${pct(s.sec[k].infra)}</span><span>${SECTORS[k].population.toLocaleString()} ${SECTORS[k].popLabel}</span><span class="fc" id="fc-${k}">${(this.fcHtml && this.fcHtml[k]) || (this.intel && this.intel.connected ? 'Intel AI 12h forecast …' : '')}</span>${!first && delta < -0.05 ? `<span style="color:var(--amber)">−${r1(-delta)} L · trust cost</span>` : ''}`;
        if (src !== 'r-' + k) $('r-' + k).value = vals[k];
        if (src !== 'n-' + k) $('n-' + k).value = vals[k];
      }
      const arc = $('gArc'); arc.style.strokeDashoffset = 251 - 251 * proj / 100; arc.style.stroke = col(proj);
      $('gTxt').textContent = Math.round(proj) + '%';
      $('pop').textContent = `≈ ${Math.round(helped).toLocaleString()} of ${SECTOR_KEYS.reduce((a, k) => a + SECTORS[k].population, 0).toLocaleString()} people adequately supplied`;
      $('warn').textContent = rem > 0.05 ? `${r1(rem)} L still unallocated. Unallocated water stays in the tanker for emergencies.` : '';
      $('bConfirm').disabled = sum > avail + 1e-6 || (first && sum < 1);
      if (this.intel && this.intel.connected) { clearTimeout(this.fcT); this.fcT = setTimeout(() => this.intel.forecast(s, { ...vals }).then(f => { if (!f) return; this.fcHtml = this.fcHtml || {}; for (const k of SECTOR_KEYS) { this.fcHtml[k] = `Intel AI 12h forecast <b style="color:${col(f.by[k].h12)}">${Math.round(f.by[k].h12)}%</b>`; const e = $('fc-' + k); if (e) e.innerHTML = this.fcHtml[k]; } const fe = $('fcNote'); if (fe) fe.textContent = `What-if forecast by OpenVINO on ${f.device} · ${f.ms.toFixed(2)} ms`; }), 150); }
    };
    const setV = (k, v, src) => {
      v = Math.max(0, Math.round(v * 2) / 2);
      let others = 0; for (const o of SECTOR_KEYS) if (o !== k) others += vals[o];
      const max = Math.floor((avail - others) * 2) / 2;
      if (v > max) { v = Math.max(0, max); this.audio.deny(); $('warn').textContent = 'Total allocation cannot exceed the available water.'; }
      vals[k] = v; update(src);
    };
    for (const k of SECTOR_KEYS) {
      $('r-' + k).oninput = e => setV(k, +e.target.value, 'r-' + k);
      $('n-' + k).onchange = e => setV(k, parseFloat(e.target.value) || 0, null);
    }
    w.querySelectorAll('.num button').forEach(b => b.onclick = () => setV(b.dataset.k, vals[b.dataset.k] + (+b.dataset.d), null));
    $('bReset').onclick = () => { for (const k of SECTOR_KEYS) vals[k] = first ? 0 : orig[k]; update(); };
    $('bConfirm').onclick = () => { const res = onApply({ ...vals }); if (res && !res.ok) { $('warn').textContent = res.msg; this.audio.deny(); return; } this.audio.pour(); this.close(); };
    update();
  }

  // ------------------------------------------------------------------ map
  map(playerPos) {
    const s = this.sim;
    // district polygons in a 600x600 map space; world (-128..128) maps onto it
    const D = {
      hospital: 'M40 60 L270 40 L285 270 L60 285 Z', industry: 'M330 40 L560 70 L545 280 L315 270 Z',
      residential: 'M60 315 L285 330 L270 560 L45 535 Z', public: 'M315 330 L545 320 L560 550 L330 565 Z',
    };
    const C = { hospital: [165, 165], industry: [440, 165], residential: [165, 440], public: [440, 440] };
    const fillOf = k => { const st = statusOf(s.sec[k].stab); return st === 'stable' ? '#2fa864' : st === 'warning' ? '#c98b1e' : '#c42a22'; };
    const px = 300 + playerPos.x / 128 * 270, pz = 300 + playerPos.z / 128 * 270;
    const inside = playerPos.x > 500;
    const w = this.open(`${this.head('CITY STATUS MAP — LIVE', s.clock().text + ' · Select a district to inspect it')}
      <div class="mapw"><div><svg viewBox="0 0 600 600" width="100%" style="max-height:66vh;background:#081118;border-radius:8px;border:1px solid var(--line)">
        <defs><pattern id="gr" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0 L0 0 0 30" fill="none" stroke="#12303f" stroke-width="1"/></pattern></defs>
        <rect width="600" height="600" fill="url(#gr)"/>
        ${SECTOR_KEYS.map(k => `<path class="d" data-k="${k}" d="${D[k]}" fill="${fillOf(k)}" fill-opacity=".72"/>`).join('')}
        <path d="M300 0 V600 M0 300 H600" stroke="#2a3a48" stroke-width="16"/>
        <path d="M0 160 H600 M0 440 H600 M160 0 V600 M440 0 V600" stroke="#22323e" stroke-width="7"/>
        ${SECTOR_KEYS.map(k => `<g transform="translate(${C[k][0] - 14},${C[k][1] - 30})" style="color:#fff;pointer-events:none"><circle cx="14" cy="14" r="17" fill="rgba(0,0,0,.45)"/><g transform="translate(6,6)">${ICON[k]}</g></g><text x="${C[k][0]}" y="${C[k][1] + 14}" text-anchor="middle" fill="#fff" font-family="Oswald" font-size="17" style="pointer-events:none">${SECTORS[k].district.toUpperCase()}</text><text x="${C[k][0]}" y="${C[k][1] + 36}" text-anchor="middle" fill="#fff" font-family="Oswald" font-size="22" font-weight="700" style="pointer-events:none">${pct(s.sec[k].stab)}</text>`).join('')}
        <rect x="285" y="275" width="30" height="20" fill="#45c6ff" stroke="#fff"/><text x="300" y="313" text-anchor="middle" fill="#45c6ff" font-size="11" font-family="Oswald">COMMAND</text>
        ${s.active.map(a => { const ev = EVENTS[a.id]; const k = ev.sector || 'public'; return `<circle cx="${C[k][0] + 60}" cy="${C[k][1] - 40}" r="9" fill="#ff2a2a"><animate attributeName="r" values="7;12;7" dur="1.2s" repeatCount="indefinite"/></circle>`; }).join('')}
        ${this.cxPins ? this.cxPins() : ''}
        ${inside ? '' : `<g transform="translate(${px},${pz})"><circle r="7" fill="#fff"/><circle r="12" fill="none" stroke="#fff" stroke-opacity=".5"/></g>`}
      </svg>
      <div style="display:flex;gap:16px;font-size:12px;margin-top:8px;color:var(--mute)"><span><span class="pill bg-stable">GREEN</span> Stable</span><span><span class="pill bg-warning">YELLOW</span> Warning</span><span><span class="pill bg-critical">RED</span> Critical</span><span>● You</span></div></div>
      <div id="mapInfo"></div></div>`);
    const info = k => {
      const x = s.sec[k], cfg = SECTORS[k], st = statusOf(x.stab);
      const evs = s.active.filter(a => EVENTS[a.id].sector === k);
      const people = NPCS.filter(n => n.sector === k);
      $('mapInfo').innerHTML = `<h3 style="font-size:22px;color:${cfg.color}">${cfg.district}</h3>
        <div style="margin:6px 0 14px"><span class="pill bg-${st}">${st.toUpperCase()}</span></div>
        <div class="kv"><span>Water allocation (remaining)</span><b>${r1(x.store)} L</b><span>Consumed so far</span><b>${r1(x.consumed)} L</b><span>Supply vs demand</span><b class="st-${statusOf(x.ratio * 100)}">${Math.round(x.ratio * 100)}%</b><span>Stability</span><b class="st-${st}">${pct(x.stab)}</b><span>Infrastructure condition</span><b class="st-${statusOf(x.infra)}">${pct(x.infra)}</b>${k === 'industry' ? `<span>Productivity / employment</span><b>${pct(x.prod)}</b>` : ''}<span>Population affected</span><b>${cfg.population.toLocaleString()} ${cfg.popLabel}</b><span>${TRUST_GROUPS[cfg.trust]} trust</span><b>${Math.round(s.trust[cfg.trust])}/100</b></div>
        <h3 style="font-size:14px;color:var(--mute);margin:16px 0 6px">ACTIVE EVENTS & REQUESTS</h3>
        ${evs.length ? evs.map(a => `<div class="req"><b>${EVENTS[a.id].title}</b><br>${EVENTS[a.id].text}</div>`).join('') : `<div style="font-size:13px;color:var(--mute)">None.</div>`}
        ${x.stab < 35 ? `<div class="req">${cfg.lowText}</div>` : ''}
        <h3 style="font-size:14px;color:var(--mute);margin:16px 0 6px">KEY PEOPLE</h3>
        ${people.map(n => `<div style="font-size:13px;margin:3px 0">${n.name} <span style="color:var(--mute)">· ${n.role}</span></div>`).join('')}`;
      w.querySelectorAll('path.d').forEach(p => p.classList.toggle('sel', p.dataset.k === k));
    };
    w.querySelectorAll('path.d').forEach(p => p.onclick = () => info(p.dataset.k));
    const worst = SECTOR_KEYS.reduce((a, k) => s.sec[k].stab < s.sec[a].stab ? k : a, 'hospital');
    info(worst);
  }

  advisor() {
    const msgs = this.sim.advisor(); const I = this.intel;
    this.open(`${this.head('AQUA · AI EMERGENCY ADVISOR', I && I.connected ? `Running on ${I.status.device_name} via Intel OpenVINO ${I.status.openvino.split('-')[0]}. AQUA advises — you decide.` : 'Rule-based analysis of live city data (start the Intel AI server for OpenVINO forecasts). AQUA advises — you decide.')}
      <div class="adv"><div>${advisorPortrait(120)}</div><div>
      ${I && I.connected ? `<div class="intelbox"><h4>INTEL AI FORECAST · OPENVINO ON ${I.status.device}</h4><div id="advFc" style="font-size:13px">Running neural forecast…</div></div>
      <div class="intelbox"><h4>AQUA BRIEFING · ${I.llmReady ? 'OPENVINO GENAI · ' + I.status.llm.model + ' ON ' + I.status.llm.device : 'LANGUAGE MODEL ' + String(I.status.llm.status).toUpperCase()}</h4><div id="advLlm" style="font-size:14px">${I.llmReady ? 'Generating briefing on Intel hardware…' : 'Using rule-based briefing below.'}</div></div>` : ''}
      ${!this.sim.started ? aquaWarnings(this.sim).filter(w => w.k).map(w => `<div class="msg ${w.sev}"><b>${w.title}:</b> ${w.text}</div>`).join('') : ''}
      ${msgs.map(m => `<div class="msg ${m.sev}">${m.text}</div>`).join('')}
      <p style="font-size:12px;color:var(--mute)">City stability ${pct(this.sim.cityStability)} · Average trust ${Math.round(this.sim.avgTrust)} · ${this.sim.phase.label}</p></div></div>`);
    if (I && I.connected) {
      I.forecast(this.sim).then(f => {
        const el = $('advFc'); if (!el || !f) return;
        el.innerHTML = SECTOR_KEYS.map(k => { const b = f.by[k]; const crit = b.h12 < 35 && b.now >= 35; return `<div class="sbar" style="grid-template-columns:110px minmax(0,1fr) 210px;font-size:12px"><span>${SECTORS[k].name}</span><b><i style="width:${b.h12}%;background:${col(b.h12)}"></i></b><span>${pct(b.now)} → ${pct(b.h6)} → <b class="st-${statusOf(b.h12)}">${pct(b.h12)}</b></span></div>${crit ? `<div class="req">Predicted to fall below the critical threshold within 12 hours.</div>` : ''}`; }).join('') + `<div class="fc">Now → +6h → +12h · inference ${f.ms.toFixed(2)} ms on ${f.device}</div>`;
        if (I.llmReady) I.advise(this.sim).then(r => { const e = $('advLlm'); if (e) e.innerHTML = r && r.text ? `${r.text}<div class="fc">Generated locally in ${(r.ms / 1000).toFixed(1)} s · ${r.tokens_per_s} tokens/s · no cloud</div>` : 'Language model busy — rule-based briefing below.'; });
      });
    }
  }

  // command-centre Time Control console (same speeds as the HUD selector)
  timeControl(cur, onSet) {
    const s = this.sim;
    const sp = [[0, 'PAUSE', 'Stops the 72-hour clock'], [1, '1×', '1 game hour = 9 s'], [2, '2×', '1 game hour = 4.5 s'], [4, '4×', '1 game hour = 2.3 s'], [8, '8×', '1 game hour = 1.1 s'], [16, '16×', '1 game hour = 0.56 s']];
    const w = this.open(`${this.head('TIME CONTROL CONSOLE', `${s.clock().text} · ${s.started ? Math.ceil(s.hoursLeft) + ' hours remaining' : 'the clock starts when you confirm the first allocation'}`)}
      <div class="tc">${sp.map(([v, l, d]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}"><b>${l}</b><span>${d}</span></button>`).join('')}</div>
      <p style="font-size:13px;color:var(--mute)">Higher speeds advance simulation time faster: water consumption, events and stability all follow the same 72-hour rules. The clock is held while consoles, dialogue or decisions are open, so nothing expires while you read. Keys: <kbd>1</kbd>–<kbd>5</kbd> for speeds, <kbd>P</kbd> to pause.</p>
      <div id="tcNow" style="font:600 15px Oswald,sans-serif;color:var(--acc)">Selected: ${cur === 0 ? 'PAUSED' : cur + '×'}</div>`);
    w.querySelectorAll('.tc button').forEach(b => b.onclick = () => { const v = +b.dataset.v; onSet(v); w.querySelectorAll('.tc button').forEach(x => x.classList.toggle('on', x === b)); $('tcNow').textContent = 'Selected: ' + (v === 0 ? 'PAUSED' : v + '×'); });
  }

  // command-centre Emergency Operations console
  emergencyOps() {
    const s = this.sim;
    const evHist = s.history.filter(h => h.type === 'event' || h.type === 'alert').slice(-12).reverse();
    const infra = SECTOR_KEYS.filter(k => s.sec[k].infra < 50);
    const ws = aquaWarnings(s).filter(x => x.sev !== 'info');
    this.open(`${this.head('EMERGENCY OPERATIONS CONSOLE', `${s.clock().text} · ${s.active.length} active incident${s.active.length === 1 ? '' : 's'}`)}
      <div class="two"><div>
        <h3 class="oh">ACTIVE INCIDENTS</h3>${s.active.length ? s.active.map(a => { const ev = EVENTS[a.id]; return `<div class="req"><b>${ev.title}</b> · ${ev.sector ? SECTORS[ev.sector].name : 'City-wide'}${a.until ? ` · until hour ${Math.round(a.until)}` : ''}<br>${ev.text}${ev.resolve ? `<br><b style="color:var(--amber)">Action: ${ev.resolve.label} (on site)</b>` : ''}</div>`; }).join('') : '<div class="okline">No active incidents.</div>'}
        <h3 class="oh">URGENT REQUESTS</h3>${ws.length ? ws.slice(0, 6).map(x => `<div class="req" style="border-left-color:${x.sev === 'crit' ? 'var(--red)' : 'var(--amber)'}"><b>${x.title}:</b> ${x.text}</div>`).join('') : '<div class="okline">No urgent requests.</div>'}
        <h3 class="oh">INFRASTRUCTURE WARNINGS</h3>${infra.length ? infra.map(k => `<div class="req"><b>${SECTORS[k].name}</b> infrastructure at ${Math.round(s.sec[k].infra)}%. Failure risk elevated.</div>`).join('') : '<div class="okline">All infrastructure above 50%.</div>'}
      </div><div>
        <h3 class="oh">EVENT HISTORY</h3>${evHist.length ? `<div class="log">${evHist.map(e => `<div class="${e.type}"><span>H${String(Math.floor(e.hour)).padStart(2, '0')}</span><div>${e.text}</div></div>`).join('')}</div>` : '<div style="color:var(--mute);font-size:13px">No events recorded yet.</div>'}
      </div></div>`);
  }

  log() {
    const h = [...this.sim.history].reverse();
    this.open(`${this.head('DECISION & RESOURCE LOG', 'Every allocation, event and decision is recorded')}
      <div class="two"><div class="log">${h.map(e => `<div class="${e.type}"><span>H${String(Math.floor(e.hour)).padStart(2, '0')}</span><div>${e.text}</div></div>`).join('')}</div>
      <div><h3 style="font-size:15px;color:var(--mute);margin-bottom:8px">TRUST</h3>${Object.keys(TRUST_GROUPS).map(g => `<div class="sbar"><span>${TRUST_GROUPS[g]}</span><b><i style="width:${this.sim.trust[g]}%;background:${col(this.sim.trust[g])}"></i></b><span>${Math.round(this.sim.trust[g])}</span></div>`).join('')}
      <h3 style="font-size:15px;color:var(--mute);margin:16px 0 8px">WATER ACCOUNT</h3>
      <div class="kv"><span>Delivered</span><b>100 L</b><span>Discovered / donated</span><b>+${r1(this.sim.discovered)} L</b><span>Consumed by sectors</span><b>${r1(SECTOR_KEYS.reduce((a, k) => a + this.sim.sec[k].consumed, 0))} L</b><span>Lost to leaks</span><b>${r1(this.sim.lost)} L</b><span>Diverted (corruption)</span><b>${r1(this.sim.diverted)} L</b><span>Still in the city</span><b>${r1(this.sim.cityWater)} L</b></div></div></div>`);
  }

  info(title, sub, rows, actions = []) {
    const w = this.open(`${this.head(title, sub)}<div class="kv" style="max-width:560px">${rows.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}</div>
      ${actions.length ? `<div class="actions" style="justify-content:flex-start">${actions.map((a, i) => `<button class="${a.primary ? 'go' : ''}" data-a="${i}">${a.label}</button>`).join('')}</div>` : ''}`);
    w.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = actions[+b.dataset.a]; this.close(); a.fn(); });
  }

  // ------------------------------------------------------------ dialogue
  dialogue(npc, api) {
    const el = $('dlg'); el.classList.remove('hidden'); this.dlgOpen = true;
    const render = (text, opts) => {
      const st = this.sim.npcState(npc);
      const emo = st.trustBand === 'low' ? 'Hostile' : { high: 'Hopeful', mid: 'Worried', low: 'Distressed', critical: 'Desperate' }[st.band];
      el.innerHTML = `${portrait(npc, 110, st.band)}<div><div class="nm">${npc.name}</div><div class="role">${npc.role}</div>
        <div class="meta"><span class="pill" style="background:#1c2a36">${emo}</span><span class="tr">Trust <b><i style="width:${st.trust}%;background:${col(st.trust)}"></i></b> ${Math.round(st.trust)}</span><span style="color:var(--mute)">${SECTORS[npc.sector].name} ${pct(this.sim.sec[npc.sector].stab)}</span></div>
        <div class="txt" id="dtxt"></div><div class="opts">${opts.map((o, i) => `<button data-i="${i}"><b>${i + 1}</b>${o.label}</button>`).join('')}</div></div>`;
      // typewriter
      const t = $('dtxt'); let i = 0; clearInterval(this.tw);
      this.tw = setInterval(() => { i += 2; t.textContent = '“' + text.slice(0, i) + (i >= text.length ? '”' : ''); if (i >= text.length) clearInterval(this.tw); }, 16);
      el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => opts[+b.dataset.i].fn());
      this.dlgOpts = opts;
      setTimeout(() => el.querySelector('button')?.focus({ preventScroll: true }), 30);
    };
    api.render = render; api.start();
  }
  closeDialogue() { $('dlg').classList.add('hidden'); this.dlgOpen = false; clearInterval(this.tw); }

  // ------------------------------------------------------------ decisions
  decision(d, onPick) {
    const s = this.sim; const people = d.npcs.map(id => NPCS.find(n => n.id === id));
    const w = this.open(`<div class="eyebrow">EMERGENCY REQUEST · HOUR ${Math.floor(s.hour)}</div><h2>${d.title}</h2><div class="desc">${d.desc}</div>
      <div class="who">${people.map(n => `<div>${portrait(n, 64, bandOf(s.sec[n.sector].stab))}<span><b>${n.name}</b><br><span style="color:#c9b0aa">${n.role}</span></span></div>`).join('')}</div>
      <div class="facts"><div><b>${d.litres} L</b>water requested</div><div><b>${r1(s.reserve)} L</b>unallocated reserve</div><div><b>${r1(s.available)} L</b>unconsumed in the city</div></div>
      <div class="opts2">${d.options.map((o, i) => `<button class="opt ${'abc'[i]}" data-i="${i}"><span class="l">${'ABC'[i]} · ${o.label}</span><span class="s">${o.sub}</span><span class="r">Immediate risk: ${o.risk}</span></button>`).join('')}</div>
      <p style="font-size:12px;color:#a88;margin-top:14px">If the unallocated reserve can't cover a request, the litres are drawn from other sectors' unconsumed water. Not every consequence is visible now.</p>`, 'dec');
    w.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const o = d.options[+b.dataset.i]; this.modalOpen = false; $('modal').classList.add('hidden'); onPick(o); });
  }
  finalDecision(opts, onPick) {
    const s = this.sim; const menon = NPCS.find(n => n.id === 'menon'), lak = NPCS.find(n => n.id === 'lakshmi');
    const w = this.open(`<div class="eyebrow" style="text-align:center">THE FINAL DECISION · HOUR ${Math.floor(s.hour)} · SIMULATION PAUSED</div>
      <div class="final5">${s.sealed} L<small>EMERGENCY RESERVE</small></div>
      <div class="opts2" style="margin-top:10px">
        <button class="opt a" data-i="0"><div style="display:flex;gap:12px;align-items:center">${portrait(menon, 72, bandOf(s.sec.hospital.stab))}<div><span class="l">A · SAVE THE HOSPITAL</span><span class="s">${opts[0].sub}</span><span class="r">Hospital ${pct(s.sec.hospital.stab)} · Staff trust ${Math.round(s.trust.medical)}</span></div></div></button>
        <button class="opt b" data-i="1"><div style="display:flex;gap:12px;align-items:center">${portrait(lak, 72, bandOf(s.sec.residential.stab))}<div><span class="l">B · SAVE THE SHELTER</span><span class="s">${opts[1].sub}</span><span class="r">Residential ${pct(s.sec.residential.stab)} · Resident trust ${Math.round(s.trust.residents)}</span></div></div></button>
      </div><p style="text-align:center;color:#c9a0a0;font-size:13px;margin-top:16px">There is no more water. Neither choice is right.</p>`, 'dec');
    w.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { this.modalOpen = false; $('modal').classList.add('hidden'); onPick(opts[+b.dataset.i]); });
  }

  // --------------------------------------------------------------- report
  report(ev, onNext) {
    const S = ev.sectors;
    const w = this.open(`<div class="rep">${`<div class="whead"><div><div style="color:var(--acc);font:700 13px Oswald;letter-spacing:.16em">HOUR 72 · FINAL 72-HOUR REPORT</div><h2>CITY SURVIVAL REPORT</h2></div></div>`}
      <div class="grid4"><div class="stat"><b>${r1(ev.used)} L</b><span>Total water used</span></div><div class="stat"><b>${ev.helped.toLocaleString()}</b><span>People adequately supplied (avg)</span></div><div class="stat"><b class="st-${statusOf(ev.city)}">${pct(ev.city)}</b><span>City stability</span></div><div class="stat"><b>${Math.round(ev.trust)}%</b><span>Overall public trust</span></div><div class="stat"><b>${ev.leadership}/100</b><span>Leadership score</span></div><div class="stat"><b>${r1(ev.lost + ev.diverted)} L</b><span>Lost to leaks & corruption</span></div></div>
      <div class="two"><div><h3 style="font-size:15px;color:var(--mute);margin-bottom:6px">SECTORS</h3>
        ${S.map(x => `<div class="sbar"><span>${x.name}</span><b><i style="width:${x.stab}%;background:${col(x.stab)}"></i></b><span>${pct(x.stab)}</span></div><div style="font-size:11.5px;color:var(--mute);margin:-2px 0 8px 118px">avg supply ${Math.round(x.avg * 100)}% · consumed ${r1(x.consumed)} L · infra ${pct(x.infra)}${x.k === 'industry' ? ' · productivity ' + pct(x.prod) : ''}</div>`).join('')}
        <h3 style="font-size:15px;color:var(--mute);margin:14px 0 6px">NPC RELATIONSHIPS</h3>
        ${Object.keys(TRUST_GROUPS).map(g => `<div class="sbar"><span>${TRUST_GROUPS[g]}</span><b><i style="width:${ev.trustAll[g]}%;background:${col(ev.trustAll[g])}"></i></b><span>${Math.round(ev.trustAll[g])}</span></div>`).join('')}</div>
      <div><h3 style="font-size:15px;color:var(--mute);margin-bottom:6px">LEADERSHIP PROFILE (revealed)</h3>
        ${Object.entries(ev.comp).map(([k, v]) => `<div class="sbar" style="grid-template-columns:160px minmax(0,1fr) 34px"><span>${k}</span><b><i style="width:${v}%;background:var(--acc)"></i></b><span>${Math.round(v)}</span></div>`).join('')}
        <h3 style="font-size:15px;color:var(--mute);margin:14px 0 6px">YOUR DECISIONS</h3>
        <div class="log" style="max-height:24vh">${ev.decisions.map(e => `<div class="decision"><span>H${Math.floor(e.hour)}</span><div>${e.text}</div></div>`).join('') || '<div>No moral decisions recorded.</div>'}</div>
        ${ev.cx && (ev.cx.evidence || ev.cx.path) ? `<h3 style="font-size:15px;color:#ff8a80;margin:14px 0 6px">THE HIDDEN WATER INVESTIGATION</h3><div class="kv"><span>Evidence collected</span><b>${ev.cx.evidence} / 16 · progress ${ev.cx.progress}%</b><span>Factory decision</span><b>${ev.cx.factory ? ev.cx.factory.toUpperCase() : '—'}</b><span>Your path</span><b>${ev.cx.path ? ev.cx.path.toUpperCase() : 'undecided'}</b><span>Site R-7</span><b>${ev.cx.reservoir.found ? `${ev.cx.reservoir.transferred} L transferred · ${ev.cx.reservoir.remaining} L left` : 'never found'}</b><span>Gov. confidence · public awareness</span><b>${ev.cx.gov} · ${ev.cx.awareness}</b></div>` : ''}
        <div style="font-size:12.5px;color:var(--mute);margin-top:8px">Events: ${ev.stats.events} · resolved on site: ${ev.stats.resolved} · promises kept ${ev.stats.promisesKept} / broken ${ev.stats.promisesBroken}</div></div></div>
      <div class="actions"><button class="go" id="bEnd">See how the city remembers you →</button></div></div>`);
    $('bEnd').onclick = () => { this.modalOpen = false; $('modal').classList.add('hidden'); onNext(); };
  }

  ending(ev, quotes, onRestart) {
    const e = $('ending'); const i = ev.info;
    $('endIn').innerHTML = `<div class="lab">ENDING ${ev.ending}</div><h1 style="color:${i.color}">${i.title}</h1><p>${i.text}</p>
      ${quotes.map(q => `<div class="q">“${q.text}” — ${q.who}</div>`).join('')}
      <div style="font-size:13px;color:#cfc;margin-top:10px;opacity:.9">City stability ${pct(ev.city)} · Trust ${Math.round(ev.trust)} · Leadership ${ev.leadership}/100</div>
      ${ev.rain ? `<div style="font-size:13px;color:#9fd8ff;margin-top:4px;opacity:.9">The First Rain: ${ev.rain.caught.toFixed(1)} L caught · the city rebuilt with rainwater harvesting</div>` : ''}
      <div class="msg" id="endMsg">${FINAL_MESSAGE}<br><b style="color:#9fd8ff">${SAVE_MESSAGE}</b></div>
      <div class="btns" id="endBtns"><button class="btn primary" id="bAgain">Play again</button><button class="btn" id="bRep">View report</button></div>`;
    e.classList.add('show');
    setTimeout(() => $('endMsg').style.opacity = 1, 6000);
    setTimeout(() => $('endBtns').style.opacity = 1, 8000);
    $('bAgain').onclick = onRestart;
    $('bRep').onclick = () => { e.classList.remove('show'); this.report(ev, () => e.classList.add('show')); };
  }
}
