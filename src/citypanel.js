// ============================================================================
// City Control Panel — playful isometric water network used inside the
// Command Centre (terminal + network monitor). Click buildings to open their
// valves; AQUA warnings run from the very first second.
// Gameplay still goes through sim.applyAllocation (95 L + 5 L sealed rules).
// ============================================================================
import { SECTORS, SECTOR_KEYS, EVENTS } from './config.js';

const r1 = v => Math.round(v * 10) / 10;
const $ = id => document.getElementById(id);
const PIPE = r => r >= 0.7 ? '#39b6ff' : r >= 0.45 ? '#ffb547' : '#ff4b4b';
const POS = { hospital: [-235, 0], industry: [0, -235], residential: [0, 235], public: [235, 0] };
const VALVE = { hospital: '01', residential: '02', industry: '03', public: '04' };
const SHORT = {
  hospital: { zero: 'Valve closed. ICU and dialysis have no water!', crit: 'Sanitation failing, surgeries at risk!', warn: 'Wards rationing cups of water.' },
  residential: { zero: 'Taps are dry. Families have no drinking water!', crit: 'Tap pressure critical! Queues growing.', warn: 'Low pressure in the tower blocks.' },
  industry: { zero: 'Cooling lines dry. Shutdown imminent!', crit: 'Machines overheating, shifts cancelled.', warn: 'Production slowing down.' },
  public: { zero: 'Fire reserve empty. No emergency response!', crit: 'Fire station and shelters failing!', warn: 'Shelters rationing water.' },
};

// projection of a draft allocation (same formula the dashboard uses)
export function project(s, vals) {
  const hl = Math.max(1, s.hoursLeft); const by = {}; let city = 0;
  for (const k of SECTOR_KEYS) {
    const d = SECTORS[k].demand * s.sec[k].demandMul; const ratio = Math.min(1, (vals[k] / hl) / d);
    const target = Math.max(0, Math.min(100, 10 + 82 * Math.pow(ratio, 0.85) + (s.trust[SECTORS[k].trust] - 50) * 0.16 + (s.sec[k].infra - 60) * 0.12 + s.phase.mod));
    by[k] = { ratio, target, need: d * hl }; city += target * SECTORS[k].weight;
  }
  return { by, city, hl };
}

// AQUA warnings for a draft (or the live state). Runs before allocation too.
export function aquaWarnings(s, vals, fc) {
  vals = vals || Object.fromEntries(SECTOR_KEYS.map(k => [k, s.sec[k].store]));
  const p = project(s, vals); const out = [];
  const ks = [...SECTOR_KEYS].sort((a, b) => p.by[a].ratio * (2 - SECTORS[a].weight * 3) - p.by[b].ratio * (2 - SECTORS[b].weight * 3));
  for (const k of ks) {
    const r = p.by[k].ratio, N = SECTORS[k].name.toUpperCase();
    if (vals[k] < 0.05) out.push({ k, sev: 'crit', title: N, text: SHORT[k].zero });
    else if (r < 0.45) out.push({ k, sev: 'crit', title: N, text: `${SHORT[k].crit} Supply ${Math.round(r * 100)}% of demand.` });
    else if (r < 0.7) out.push({ k, sev: 'warn', title: N, text: `${SHORT[k].warn} Supply ${Math.round(r * 100)}% of demand.` });
    if (fc && fc.by[k] && fc.by[k].h12 < 35) out.push({ k, sev: 'crit', title: `${N} · INTEL AI`, text: `Forecast to fall to ${Math.round(fc.by[k].h12)}% stability within 12 hours.` });
  }
  for (const a of s.active) { const ev = EVENTS[a.id]; out.push({ k: ev.sector, sev: 'crit', title: ev.title.toUpperCase(), text: ev.resolve ? `${ev.resolve.label} on site.` : 'Ongoing emergency.' }); }
  if (!s.started) out.push({ k: null, sev: 'info', title: 'AQUA', text: 'City demand is ~150 L but only 95 L can be shared. No split satisfies everyone.' });
  return out;
}

// ------------------------------------------------------------ iso drawing
const SVG_CSS = `.cityiso .bld{cursor:pointer}.cityiso .bld:hover .hit{fill:rgba(255,255,255,.12)}.cityiso .bld:active{transform:translateY(2px)}
.cityiso .tk{font:700 13px Oswald,sans-serif;fill:#fff;letter-spacing:.1em;paint-order:stroke;stroke:#2b2522;stroke-width:3}
.cityiso .tk2{font:600 11.5px Inter,Arial,sans-serif;fill:#fff;paint-order:stroke;stroke:#2b2522;stroke-width:3}
.cityiso .tn{font:700 13px Oswald,sans-serif;letter-spacing:.08em}.cityiso .tv{font:700 14px Inter,Arial,sans-serif;fill:#fff}
.cityiso .flow{animation:cpflow 1s linear infinite}@keyframes cpflow{to{stroke-dashoffset:-44}}
.cityiso .smoke{animation:cpsmoke 3.3s linear infinite;transform-box:fill-box;transform-origin:center;opacity:0}@keyframes cpsmoke{0%{transform:translate(0,0) scale(.5);opacity:.7}100%{transform:translate(30px,-60px) scale(2.2);opacity:0}}
.cityiso .ping{animation:cpping 1s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes cpping{50%{transform:scale(1.25)}}
.cityiso .drip{animation:cpdrip 1s linear infinite}@keyframes cpdrip{to{transform:translateY(26px);opacity:0}}
.cityiso .blink{animation:cpblink .8s steps(2) infinite}@keyframes cpblink{50%{fill:#e53935}}
.cityiso .sel .hit{animation:cpsel 1.4s linear infinite}@keyframes cpsel{to{stroke-dashoffset:-28}}`;
const CX = 500, CY = 318;
const iso = (x, z, y = 0) => [CX + (x - z) * 0.866, CY + (x + z) * 0.5 - y];
const pts = a => a.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
const poly = (a, fill, extra = '') => `<polygon points="${pts(a)}" fill="${fill}" ${extra}/>`;
function box(x, z, w, d, h, top, left, right, y = 0, extra = '') {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
  return poly([iso(x0, z1, y), iso(x1, z1, y), iso(x1, z1, y1), iso(x0, z1, y1)], left, extra) +
    poly([iso(x1, z0, y), iso(x1, z1, y), iso(x1, z1, y1), iso(x1, z0, y1)], right, extra) +
    poly([iso(x0, z0, y1), iso(x1, z0, y1), iso(x1, z1, y1), iso(x0, z1, y1)], top, extra);
}
// windows on the two visible faces
function windows(x, z, w, d, h, rows, cols, color, y = 0) {
  let o = ''; const x0 = x - w / 2, z1 = z + d / 2, x1 = x + w / 2, z0 = z - d / 2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const v0 = y + h * (0.18 + r * 0.72 / rows), v1 = v0 + h * 0.4 / rows;
    const u0 = (c + 0.25) / cols, u1 = (c + 0.75) / cols;
    o += poly([iso(x0 + w * u0, z1, v0), iso(x0 + w * u1, z1, v0), iso(x0 + w * u1, z1, v1), iso(x0 + w * u0, z1, v1)], color);
    o += poly([iso(x1, z0 + d * u0, v0), iso(x1, z0 + d * u1, v0), iso(x1, z0 + d * u1, v1), iso(x1, z0 + d * u0, v1)], color, 'opacity=".75"');
  }
  return o;
}
function house(x, z, w, d, h, wall, roof, roofD) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, r = h * 0.55;
  return poly([iso(x0, z0, h), iso(x1, z0, h), iso(x1, z, h + r), iso(x0, z, h + r)], roofD) +
    box(x, z, w, d, h, wall, wall, shade(wall, -0.18)) +
    poly([iso(x0, z1, h), iso(x1, z1, h), iso(x1, z, h + r), iso(x0, z, h + r)], roof) +
    poly([iso(x1, z0, h), iso(x1, z1, h), iso(x1, z, h + r)], shade(wall, -0.25)) +
    poly([iso(x + w * 0.1, z1, 0), iso(x + w * 0.3, z1, 0), iso(x + w * 0.3, z1, h * 0.55), iso(x + w * 0.1, z1, h * 0.55)], '#3a2a20') +
    cyl(x - w * 0.22, z - d * 0.1, 7, 12, '#1d2a33', '#2c3b46', h + r * 0.6);
}
function cyl(x, z, r, h, side, top, y = 0) {
  const [bx, by] = iso(x, z, y), [tx, ty] = iso(x, z, y + h); const rx = r * 1.2247, ry = r * 0.7071;
  return `<path d="M${bx - rx} ${by} L${tx - rx} ${ty} A${rx} ${ry} 0 0 1 ${tx + rx} ${ty} L${bx + rx} ${by} A${rx} ${ry} 0 0 1 ${bx - rx} ${by}Z" fill="${side}"/><ellipse cx="${tx}" cy="${ty}" rx="${rx}" ry="${ry}" fill="${top}"/>`;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
  const m = v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return '#' + ((1 << 24) + (m(r) << 16) + (m(g) << 8) + m(b)).toString(16).slice(1);
}
function tree(x, z, s = 1) {
  const [a, b] = iso(x, z, 0);
  return `<g stroke="#4a3426" stroke-width="${2.4 * s}" stroke-linecap="round" fill="none"><path d="M${a} ${b} l0 ${-26 * s} M${a} ${b - 14 * s} l${-9 * s} ${-9 * s} M${a} ${b - 20 * s} l${8 * s} ${-10 * s} M${a} ${b - 26 * s} l${-4 * s} ${-7 * s}"/></g>`;
}

const BUILD = {
  hospital([x, z]) {
    return box(x + 40, z - 30, 46, 40, 26, '#d8dde0', '#c3c9cd', '#9aa3a9') +
      box(x, z, 96, 74, 62, '#f2f4f5', '#dfe4e7', '#b9c1c7') + windows(x, z, 96, 74, 62, 4, 5, '#7fc7ff') +
      box(x, z - 4, 30, 9, 1.5, '#e53935', '#c62828', '#b71c1c', 62) + box(x, z - 4, 9, 30, 1.5, '#e53935', '#c62828', '#b71c1c', 62) +
      `<ellipse cx="${iso(x + 28, z + 18, 62)[0]}" cy="${iso(x + 28, z + 18, 62)[1]}" rx="13" ry="7.5" fill="none" stroke="#ffd34d" stroke-width="2"/>` +
      box(x - 18, z + 58, 26, 13, 12, '#ffffff', '#eceff1', '#cfd8dc') + box(x - 18, z + 58, 26, 2, 3, '#e53935', '#e53935', '#c62828', 6) +
      box(x - 12, z + 58, 2, 6, 3, '#4fc3f7', '#4fc3f7', '#4fc3f7', 12, 'class="blink"') +
      [[-34, -40], [-20, -40]].map(([a, b]) => box(x + a, z + b, 12, 7, 1, '#1e3a6a', '#16305a', '#10244a', 62)).join('');
  },
  industry([x, z]) {
    let saw = ''; for (let i = 0; i < 4; i++) { const xx = x - 45 + i * 26; saw += poly([iso(xx, z - 45, 44), iso(xx, z + 45, 44), iso(xx + 20, z + 45, 58), iso(xx + 20, z - 45, 58)], '#8d6e63') + poly([iso(xx + 20, z - 45, 44), iso(xx + 20, z + 45, 44), iso(xx + 20, z + 45, 58), iso(xx + 20, z - 45, 58)], '#5d4037'); }
    return cyl(x - 70, z + 40, 14, 58, '#a1887f', '#bcaaa4') + cyl(x - 70, z + 6, 14, 58, '#a1887f', '#bcaaa4') +
      box(x, z, 110, 92, 44, '#7a6a5e', '#8a7a6c', '#625449') + windows(x, z, 110, 92, 44, 2, 6, '#ffcc66') + saw +
      box(x + 30, z - 30, 13, 13, 118, '#5a4a40', '#6d5a4c', '#4a3c33') + box(x + 52, z - 6, 13, 13, 100, '#5a4a40', '#6d5a4c', '#4a3c33') +
      box(x + 30, z - 30, 13, 13, 6, '#c62828', '#d32f2f', '#b71c1c', 104) + box(x + 52, z - 6, 13, 13, 6, '#c62828', '#d32f2f', '#b71c1c', 86) +
      [[30, -30, 124], [52, -6, 106]].map(([a, b, h], i) => { const [sx, sy] = iso(x + a, z + b, h); return [0, 1, 2].map(j => `<circle class="smoke" cx="${sx}" cy="${sy}" r="${8 + j * 3}" fill="#9e9089" style="animation-delay:${-(j * 1.1 + i * 0.6)}s"/>`).join(''); }).join('');
  },
  residential([x, z]) {
    return house(x - 42, z - 38, 54, 44, 34, '#e9c79a', '#c0573e', '#9a4532') + house(x + 40, z - 40, 50, 42, 44, '#d7b8e0', '#7b5ea7', '#5f4885') +
      house(x - 44, z + 36, 50, 42, 30, '#a8d0c8', '#d07a3a', '#a85f2c') + house(x + 38, z + 38, 54, 44, 38, '#f1df9a', '#c0573e', '#9a4532') +
      tree(x - 90, z + 5, 1) + tree(x + 6, z + 92, 0.9);
  },
  public([x, z]) {
    let cols = ''; for (let i = 0; i < 5; i++) cols += box(x - 30 + i * 15, z + 34, 6, 6, 32, '#f5ecd7', '#efe3c6', '#d9c9a5');
    return box(x + 52, z - 40, 40, 44, 30, '#e53935', '#d32f2f', '#a52020') + windows(x + 52, z - 40, 40, 44, 30, 1, 2, '#ffe082') +
      box(x, z - 6, 90, 70, 40, '#efe3c6', '#e3d4b0', '#c4b28a') + windows(x, z - 6, 90, 70, 40, 2, 5, '#8fd3ff') + cols +
      poly([iso(x - 40, z + 38, 32), iso(x + 40, z + 38, 32), iso(x, z + 38, 54)], '#e3d4b0') +
      box(x, z + 34, 86, 10, 4, '#d9c9a5', '#cbb994', '#b5a27b', 32) +
      cyl(x - 55, z - 45, 12, 34, '#4a7fa0', '#6fb0d6') + tree(x + 80, z + 50, 0.9);
  },
};

export function citySceneSVG(s, vals, { sel = null, anim = true } = {}) {
  const p = project(s, vals); let sum = 0; for (const k of SECTOR_KEYS) sum += vals[k];
  const unalloc = Math.max(0, s.available - sum), sealed = s.sealed;
  const ground = [iso(-340, -340), iso(340, -340), iso(340, 340), iso(-340, 340)];
  let o = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3b46a"/><stop offset="1" stop-color="#c8743e"/></linearGradient>
    <pattern id="crk" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M0 30 L12 26 L22 34 L38 28 L60 32 M30 0 L28 14 L34 22 L30 40 L33 60" stroke="#9c6a40" stroke-width="1.3" fill="none" opacity=".45"/></pattern></defs>
    <rect width="1000" height="600" fill="url(#sk)"/><circle cx="830" cy="70" r="40" fill="#ffe2a8" opacity=".7"/>
    ${poly(ground.map(([a, b]) => [a, b + 22]), '#7a4b2a')}${poly(ground, '#d39a5f')}${poly(ground, 'url(#crk)')}
    ${poly([iso(-340, -16), iso(340, -16), iso(340, 16), iso(-340, 16)], '#b98455', 'opacity=".6"')}${poly([iso(-16, -340), iso(16, -340), iso(16, 340), iso(-16, 340)], '#b98455', 'opacity=".6"')}`;
  o += tree(-300, -300) + tree(280, -300, 0.8) + tree(-300, 290, 1.1) + tree(150, 300, 0.8) + tree(-130, -290, 0.9);
  // order: back to front by x+z
  const items = SECTOR_KEYS.map(k => ({ k, d: POS[k][0] + POS[k][1] })).concat([{ k: 'tank', d: 0 }]).sort((a, b) => a.d - b.d);
  const pipe = k => {
    const [bx, bz] = POS[k]; const r = p.by[k].ratio, c = vals[k] > 0.05 ? PIPE(r) : '#6b2a22';
    const a = iso(Math.sign(bx) * 52, Math.sign(bz) * 52, 8), b = iso(bx - Math.sign(bx) * 62, bz - Math.sign(bz) * 62, 8);
    const dur = vals[k] > 0.05 ? Math.max(0.35, 2.4 - r * 2) : 0;
    const leak = k === 'industry' && s.isActive('pipeline_leak');
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return `<g class="pipe" data-k="${k}"><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#2b2522" stroke-width="16" stroke-linecap="round"/>
      <line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="10" stroke-linecap="round"/>
      ${dur ? `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#fff" stroke-opacity=".75" stroke-width="3.5" stroke-dasharray="7 15" stroke-linecap="round" ${anim ? `class="flow" style="animation-duration:${dur}s"` : ''}/>` : ''}
      <circle cx="${m[0]}" cy="${m[1] - 2}" r="9" fill="#e53935" stroke="#2b2522" stroke-width="3"/><path d="M${m[0] - 8} ${m[1] - 2} h16 M${m[0]} ${m[1] - 10} v16" stroke="#2b2522" stroke-width="2"/>
      ${leak ? `<g fill="#6fd0ff">${[0, 1, 2, 3].map(i => `<circle cx="${m[0] + 18 + i * 4}" cy="${m[1] - 6}" r="3" ${anim ? `class="drip" style="animation-delay:${i * 0.25}s"` : ''}/>`).join('')}</g>` : ''}</g>`;
  };
  // pipes behind tank first (hospital & industry go up-left/up-right)
  for (const k of ['hospital', 'industry']) o += pipe(k);
  for (const it of items) {
    if (it.k === 'tank') {
      const lvl = Math.min(1, (unalloc + sealed) / 100);
      const [tx, ty] = iso(0, 0, 0); const H = 92, R = 50, rx = R * 1.2247, ry = R * 0.7071;
      o += `<g id="tankG">${cyl(0, 0, R + 6, 8, '#6d6a66', '#8a8783')}${cyl(0, 0, R, H, '#5d7a8c', '#86a7b8', 8)}
        <rect x="${tx - 9}" y="${ty - 8 - H + 10}" width="18" height="${H - 20}" rx="4" fill="#12212b"/>
        <rect x="${tx - 7}" y="${ty - 8 - 10 - (H - 22) * lvl}" width="14" height="${(H - 22) * lvl}" rx="3" fill="#39b6ff"/>
        <rect x="${tx - 7}" y="${ty - 8 - 10 - (H - 22) * sealed / 100}" width="14" height="${(H - 22) * sealed / 100}" rx="2" fill="#ff4b4b"/>
        <ellipse cx="${tx}" cy="${ty - 8 - H}" rx="${rx * 0.86}" ry="${ry * 0.86}" fill="${unalloc > 0.5 ? '#2f9fe6' : '#5a6a74'}" opacity=".9"/>
        ${[-1, 1].map(sg => `<rect x="${tx + sg * rx - 4}" y="${ty - 8 - H}" width="8" height="${H}" fill="#3e5562" opacity=".7"/>`).join('')}
        <text x="${tx}" y="${ty - H - 30}" text-anchor="middle" class="tk">RESERVOIR</text>
        <text x="${tx}" y="${ty - H - 14}" text-anchor="middle" class="tk2">${r1(unalloc)} L free · ${sealed} L sealed</text></g>`;
      continue;
    }
    const k = it.k; const [bx, bz] = POS[k];
    const [ex, ey] = iso(bx, bz, 0);
    const r = p.by[k].ratio, warn = vals[k] < 0.05 || r < 0.45;
    const ev = s.active.some(a => EVENTS[a.id].sector === k);
    const tagY = { hospital: 150, industry: 165, residential: 110, public: 112 }[k];
    o += `<g class="bld${sel === k ? ' sel' : ''}" data-k="${k}">
      <ellipse cx="${ex}" cy="${ey}" rx="128" ry="74" class="hit" fill="${sel === k ? 'rgba(69,198,255,.18)' : 'rgba(0,0,0,.0)'}" stroke="${sel === k ? '#45c6ff' : 'none'}" stroke-width="3" stroke-dasharray="8 6"/>
      ${BUILD[k](POS[k])}
      <g transform="translate(${ex},${ey - tagY})" class="tag">
        <rect x="-74" y="-28" width="148" height="44" rx="10" fill="rgba(12,20,28,.88)" stroke="${PIPE(vals[k] > 0.05 ? r : 0)}" stroke-width="2"/>
        <text x="0" y="-10" text-anchor="middle" class="tn" fill="${SECTORS[k].color}">${SECTORS[k].name.toUpperCase()}</text>
        <text x="0" y="9" text-anchor="middle" class="tv">${r1(vals[k])} L · ${Math.round(r * 100)}%</text>
        ${warn || ev ? `<g transform="translate(70,-26)"><circle r="12" fill="#ff4b4b" ${anim ? 'class="ping"' : ''}/><text y="5" text-anchor="middle" fill="#fff" font-weight="800" font-size="15">!</text></g>` : ''}
      </g></g>`;
    if (k === 'hospital' || k === 'industry') continue;
  }
  for (const k of ['residential', 'public']) o += pipe(k);
  return `<svg viewBox="0 0 1000 600" xmlns="http://www.w3.org/2000/svg" class="cityiso"><style>${SVG_CSS}</style>${o}</svg>`;
}

// ---------------------------------------------------------------- the panel
export function cityPanel(ui, onApply, { title = 'CITY CONTROL PANEL', openSliders } = {}) {
  const s = ui.sim, avail = s.available, first = !s.started, I = ui.intel;
  const vals = {}; for (const k of SECTOR_KEYS) vals[k] = r1(s.sec[k].store);
  const orig = { ...vals };
  let sel = SECTOR_KEYS.reduce((a, k) => (vals[k] / SECTORS[k].demand) < (vals[a] / SECTORS[a].demand) ? k : a, 'hospital');
  let step = 1, fc = null, fcT = null;
  const w = ui.open(`<div class="cp-head"><div><h2>THE LAST 100 LITRES <span>· ${title}</span></h2><div class="cp-sub">${s.clock().text} · ${first ? 'Initial distribution · tap a building to open its valve' : 'Redistribute unconsumed water · tap a building to open its valve'}</div></div><button class="x" data-close>Close · Esc</button></div>
    <div class="cp-stage"><div class="cp-col">
      <div class="cp-ring box"><svg viewBox="0 0 80 80" width="74" height="74"><circle cx="40" cy="40" r="32" stroke="#1c2630" stroke-width="9" fill="none"/><circle id="cpArc" cx="40" cy="40" r="32" stroke="#39b6ff" stroke-width="9" fill="none" stroke-dasharray="201" stroke-dashoffset="0" transform="rotate(-90 40 40)" stroke-linecap="round"/><text id="cpPct" x="40" y="46" text-anchor="middle" fill="#fff" font-family="Oswald" font-weight="700" font-size="19">0%</text></svg>
        <div><b id="cpLeft">0 / 100 L</b><span>WATER LEFT IN RESERVOIR</span><div class="cp-bar"><i id="cpBarA"></i><i id="cpBarS"></i></div><span id="cpCity"></span></div></div>
      <div class="cp-warn" id="cpWarn"></div></div>
      <div id="cpSvg"></div>
      <div class="cp-col"><div class="cp-tele box" id="cpTele"></div>
      <div class="cp-card box" id="cpCard"></div></div>
    </div>
    <div class="cp-valves">${SECTOR_KEYS.map(k => `<button class="valve" data-k="${k}" id="v-${k}"></button>`).join('')}
      <button class="valve ovr" id="cpOvr"><b>EMERGENCY OVERRIDE</b><span>AQUA auto-balance all valves</span></button>
      ${I && I.connected && I.status.bench && I.status.bench.length ? `<button class="valve ovr intel" id="cpOpt"><b>INTEL AI OPTIMISE</b><span>Test ${(I.status.opt_plans || 2048).toLocaleString()} plans on ${I.status.bench.map(b => b.id).join(' + ')}</span></button>` : ''}</div>
    <div class="cp-actions"><span class="cp-hint">Click a building: +${'<span id="cpStep">1</span>'} L · Right-click: −1 L · Valve buttons select a sector</span><span id="cpMsg" class="warnline"></span>
      ${openSliders ? '<button id="cpSl">Precise sliders</button>' : ''}<button id="cpReset">Reset</button><button class="go" id="cpOk">Confirm Allocation</button></div>`, 'cityp');

  const sumV = () => SECTOR_KEYS.reduce((a, k) => a + vals[k], 0);
  const setV = (k, v) => {
    v = Math.max(0, Math.round(v * 2) / 2);
    let others = 0; for (const o of SECTOR_KEYS) if (o !== k) others += vals[o];
    const max = Math.floor((avail - others) * 2) / 2;
    if (v > max) { v = Math.max(0, max); ui.audio.deny(); $('cpMsg').textContent = 'The reservoir is empty: close another valve first.'; }
    else $('cpMsg').textContent = '';
    vals[k] = v; render();
  };
  const render = () => {
    const p = project(s, vals), sum = sumV(), unalloc = Math.max(0, avail - sum), left = unalloc + s.sealed;
    $('cpSvg').innerHTML = citySceneSVG(s, vals, { sel });
    $('cpSvg').querySelectorAll('.bld').forEach(b => {
      b.onclick = () => { sel = b.dataset.k; ui.audio.click(); setV(sel, vals[sel] + step); };
      b.oncontextmenu = e => { e.preventDefault(); sel = b.dataset.k; setV(sel, vals[sel] - 1); };
    });
    $('cpArc').style.strokeDashoffset = 201 - 201 * left / 100; $('cpArc').style.stroke = left > 30 ? '#39b6ff' : left > 10 ? '#ffb547' : '#ff4b4b';
    $('cpPct').textContent = Math.round(left) + '%';
    $('cpLeft').textContent = `${r1(left)} / 100 L`;
    $('cpBarA').style.width = unalloc + '%'; $('cpBarS').style.width = s.sealed + '%';
    $('cpCity').innerHTML = `Projected city stability <b style="color:${PIPE(p.city / 100 + 0.05)}">${Math.round(p.city)}%</b>`;
    for (const k of SECTOR_KEYS) {
      const r = p.by[k].ratio, d = vals[k] - orig[k];
      $('v-' + k).className = 'valve' + (sel === k ? ' on' : '');
      $('v-' + k).innerHTML = `<b>VALVE ${VALVE[k]}: ${SECTORS[k].name.toUpperCase()} · ${Math.round(r * 100)}%</b><span>${r1(vals[k])} L${!first && d < -0.05 ? ` · <em>−${r1(-d)} L trust cost</em>` : ''}</span><i style="width:${Math.round(r * 100)}%;background:${PIPE(r)}"></i>`;
    }
    const k = sel, x = s.sec[k], r = p.by[k].ratio, f = fc && fc.by[k];
    $('cpCard').innerHTML = `<h3 style="color:${SECTORS[k].color}">${SECTORS[k].district}</h3>
      <div class="cp-big">${r1(vals[k])} <small>L</small></div>
      <div class="cp-kv"><span>Supply vs demand</span><b style="color:${PIPE(r)}">${Math.round(r * 100)}%</b><span>Flow</span><b>${r1(vals[k] / p.hl)} / ${r1(SECTORS[k].demand * x.demandMul)} L/h</b><span>Stability now → target</span><b>${Math.round(x.stab)}% → ${Math.round(p.by[k].target)}%</b>${f ? `<span>Intel AI +12h</span><b style="color:${PIPE(f.h12 / 100)}">${Math.round(f.h12)}%</b>` : ''}<span>People</span><b>${SECTORS[k].population.toLocaleString()}</b></div>
      <div class="cp-btns"><button data-a="-5">−5</button><button data-a="-1">−1</button><button data-a="1">+1</button><button data-a="5">+5</button></div>
      <div class="cp-btns"><button data-a="need">Match demand</button><button data-a="zero">Close valve</button></div>
      <div class="cp-step">Building click adds <button data-s="1" class="${step === 1 ? 'on' : ''}">1 L</button><button data-s="5" class="${step === 5 ? 'on' : ''}">5 L</button></div>`;
    $('cpCard').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === 'need') setV(k, Math.ceil(p.by[k].need * 2) / 2); else if (a === 'zero') setV(k, 0); else setV(k, vals[k] + (+a)); });
    $('cpCard').querySelectorAll('[data-s]').forEach(b => b.onclick = () => { step = +b.dataset.s; $('cpStep').textContent = step; render(); });
    const ws = aquaWarnings(s, vals, fc).slice(0, 4);
    $('cpWarn').innerHTML = `<div class="cp-wt">AQUA · AI WARNINGS</div>` + ws.map(w => `<div class="wc ${w.sev}"${w.k ? ` data-k="${w.k}"` : ''}><b>${w.title}:</b> ${w.text}</div>`).join('') || '';
    $('cpWarn').querySelectorAll('[data-k]').forEach(e => e.onclick = () => { sel = e.dataset.k; render(); });
    $('cpOk').disabled = sum > avail + 1e-6 || (first && sum < 1);
    tele();
    if (I && I.connected) { clearTimeout(fcT); fcT = setTimeout(() => I.forecast(s, { ...vals }).then(f => { if (!f || !w.isConnected) return; const changed = !fc || Math.abs((fc.by[sel]?.h12 ?? 0) - (f.by[sel]?.h12 ?? 0)) > 1; fc = f; tele(); if (changed) render(); else { const ws2 = aquaWarnings(s, vals, fc).slice(0, 4); $('cpWarn').innerHTML = `<div class="cp-wt">AQUA · AI WARNINGS</div>` + ws2.map(w => `<div class="wc ${w.sev}"><b>${w.title}:</b> ${w.text}</div>`).join(''); } }), 160); }
  };
  const tele = () => {
    const e = $('cpTele'); if (!e) return;
    e.innerHTML = I && I.connected ? `<b>Intel AI Telemetry:</b> ${fc ? fc.ms.toFixed(1) + ' ms' : '…'} | ${I.status.device}<span>OpenVINO what-if forecast · ${I.status.device_name}</span>` : `<b>AQUA:</b> rule-based analysis<span>Start the Intel AI server for OpenVINO telemetry</span>`;
  };
  w.querySelectorAll('.valve[data-k]').forEach(b => b.onclick = () => { sel = b.dataset.k; render(); });
  $('cpOvr').onclick = () => {
    // AQUA balance: share all available water in proportion to remaining demand
    const p = project(s, vals); let tot = 0; for (const k of SECTOR_KEYS) tot += p.by[k].need;
    for (const k of SECTOR_KEYS) vals[k] = Math.floor(avail * p.by[k].need / tot * 2) / 2;
    ui.audio.pour && ui.audio.pour(); $('cpMsg').textContent = 'AQUA balanced all valves. Review, then confirm.'; render();
  };
  if ($('cpOpt')) $('cpOpt').onclick = async () => {
    $('cpMsg').style.color = '#7fdcff'; $('cpMsg').textContent = 'Intel AI is testing plans on every Intel device...';
    const r = await I.optimise(s, avail, { ...vals }); if (!r || !w.isConnected) { $('cpMsg').textContent = 'Intel AI server did not answer.'; return; }
    SECTOR_KEYS.forEach((k, i) => vals[k] = Math.max(0, r.plan[i]));
    let over = sumV() - avail; for (const k of SECTOR_KEYS) if (over > 0 && vals[k] > 0) { const d = Math.min(vals[k], over); vals[k] -= d; over -= d; }
    ui.audio.pour && ui.audio.pour(); render();
    $('cpMsg').style.color = '#7fdcff';
    $('cpMsg').innerHTML = `Intel AI scored ${r.plans.toLocaleString()} plans: ${r.runs.map(x => `<b>${x.id} ${x.ms.toFixed(2)} ms</b>`).join(' · ')}. Worst district in 12 h: ${Math.round(r.current_worst)}% → <b>${Math.round(r.worst)}%</b>. Review, then confirm.`;
  };
  $('cpReset').onclick = () => { for (const k of SECTOR_KEYS) vals[k] = first ? 0 : orig[k]; render(); };
  $('cpOk').onclick = () => { const res = onApply({ ...vals }); if (res && !res.ok) { $('cpMsg').textContent = res.msg; ui.audio.deny(); return; } ui.audio.pour(); ui.close(); };
  if (openSliders) $('cpSl').onclick = () => { const cb = ui.onClose; ui.onClose = null; openSliders(); ui.onClose = cb; };
  render();
  return w;
}
