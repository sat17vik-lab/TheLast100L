// Procedural canvas textures — no external image assets required.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function noise(ctx, w, h, amt, rand) {
  const id = ctx.getImageData(0, 0, w, h); const d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rand() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(id, 0, 0);
}
function tex(c, rep = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function crackedEarth() {
  const S = 512, c = cv(S, S), x = c.getContext('2d'), R = rng(7);
  const g = x.createRadialGradient(S / 2, S / 2, 50, S / 2, S / 2, S);
  g.addColorStop(0, '#b48a5f'); g.addColorStop(1, '#a07650');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '70,48,30' : '210,175,130'},${R() * 0.12})`; const r = R() * 18 + 2; x.beginPath(); x.arc(R() * S, R() * S, r, 0, 7); x.fill(); }
  // polygonal crack network
  const pts = []; for (let i = 0; i < 70; i++) pts.push([R() * S, R() * S]);
  x.strokeStyle = 'rgba(48,30,18,0.75)'; x.lineCap = 'round';
  for (const [px, py] of pts) {
    const near = pts.map(q => [q, Math.hypot(q[0] - px, q[1] - py)]).sort((a, b) => a[1] - b[1]).slice(1, 4);
    for (const [q] of near) {
      x.lineWidth = 1 + R() * 2.2; x.beginPath(); x.moveTo(px, py);
      const steps = 5; for (let s = 1; s <= steps; s++) { const t = s / steps; x.lineTo(px + (q[0] - px) * t + (R() - 0.5) * 9, py + (q[1] - py) * t + (R() - 0.5) * 9); }
      x.stroke();
    }
  }
  noise(x, S, S, 22, R);
  return tex(c, [90, 90]);
}

export function asphalt() {
  const S = 512, c = cv(S, S), x = c.getContext('2d'), R = rng(11);
  x.fillStyle = '#3b3833'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 240},${R() < 0.5 ? 0 : 220},${R() * 0.06})`; x.fillRect(R() * S, R() * S, 2, 2); }
  x.strokeStyle = 'rgba(15,12,10,0.7)';
  for (let i = 0; i < 14; i++) { x.lineWidth = 1 + R() * 1.5; x.beginPath(); let px = R() * S, py = R() * S; x.moveTo(px, py); for (let s = 0; s < 8; s++) { px += (R() - 0.5) * 60; py += (R() - 0.5) * 60; x.lineTo(px, py); } x.stroke(); }
  for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(150,120,90,${0.08 + R() * 0.1})`; x.beginPath(); x.ellipse(R() * S, R() * S, 30 + R() * 50, 10 + R() * 30, R() * 3, 0, 7); x.fill(); }
  noise(x, S, S, 18, R);
  return tex(c, [1, 1]);
}

// Building facade: returns {map, emissiveMap}. Tile = 4 columns x 4 floors (12m x 12m)
export function facade(opts) {
  const { base = '#c9b79a', glass = '#2a3a44', frame = '#8d8172', style = 'apartment', seed = 1, litChance = 0.35, warm = true } = opts;
  const W = 256, H = 256, c = cv(W, H), x = c.getContext('2d'), R = rng(seed);
  const e = cv(W, H), ex = e.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  // grime streaks
  for (let i = 0; i < 18; i++) { const gx = R() * W; const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(40,30,20,0.0)'); gr.addColorStop(1, `rgba(40,30,20,${0.08 + R() * 0.15})`); x.fillStyle = gr; x.fillRect(gx, 0, 4 + R() * 14, H); }
  const cols = 4, rows = 4, cw = W / cols, rh = H / rows;
  for (let r = 0; r < rows; r++) {
    // floor slab line
    x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, r * rh, W, 3);
    for (let col = 0; col < cols; col++) {
      let wx, wy, ww, wh;
      if (style === 'glass') { wx = col * cw + 3; wy = r * rh + 6; ww = cw - 6; wh = rh - 12; }
      else if (style === 'industrial') { wx = col * cw + 10; wy = r * rh + 22; ww = cw - 20; wh = rh * 0.28; }
      else { wx = col * cw + 14; wy = r * rh + 14; ww = cw - 28; wh = rh - 30; }
      if (style === 'industrial' && R() < 0.4) continue;
      x.fillStyle = frame; x.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      const gg = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
      gg.addColorStop(0, glass); gg.addColorStop(0.55, shade(glass, 25)); gg.addColorStop(1, shade(glass, -15));
      x.fillStyle = gg; x.fillRect(wx, wy, ww, wh);
      if (style !== 'glass' && R() < 0.35) { x.fillStyle = ['#7b4a3a', '#8a7a4a', '#4a5a6a', '#aa8866'][Math.floor(R() * 4)]; x.fillRect(wx, wy, ww * (0.3 + R() * 0.5), wh); }
      if (style !== 'glass') { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(wx + ww / 2 - 1, wy, 2, wh); }
      if (style === 'apartment' && R() < 0.5) { // balcony / AC unit
        x.fillStyle = shade(base, -30); x.fillRect(wx - 6, wy + wh - 4, ww + 12, 8);
        if (R() < 0.5) { x.fillStyle = '#d9d6cf'; x.fillRect(wx + ww - 16, wy + wh - 18, 14, 12); }
      }
      if (R() < litChance) {
        ex.fillStyle = warm ? `rgba(255,${190 + R() * 40},${110 + R() * 50},1)` : `rgba(180,220,255,1)`;
        ex.fillRect(wx, wy, ww, wh);
      }
    }
  }
  if (style === 'industrial') { for (let i = 0; i < W; i += 6) { x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(i, 0, 2, H); } }
  noise(x, W, H, 16, R);
  const map = tex(c), em = tex(e);
  return { map, emissiveMap: em };
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
  r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

export function textTexture(text, o = {}) {
  const { w = 512, h = 128, bg = '#b01818', fg = '#ffffff', font = 'bold 64px Oswald, Arial Narrow, Arial', border = null, align = 'center', sub = null } = o;
  const c = cv(w, h), x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  if (border) { x.strokeStyle = border; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8); }
  x.fillStyle = fg; x.font = font; x.textAlign = align; x.textBaseline = 'middle';
  const lines = text.split('\n');
  const lh = h / (lines.length + (sub ? 0.6 : 0));
  lines.forEach((l, i) => x.fillText(l, align === 'center' ? w / 2 : 20, lh * (i + 0.5)));
  if (sub) { x.font = `bold ${Math.round(h * 0.16)}px Arial`; x.fillText(sub, w / 2, h - lh * 0.35); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function softDot(color = '255,255,255') {
  const c = cv(64, 64), x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(0.4, `rgba(${color},0.45)`); g.addColorStop(1, `rgba(${color},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function panelTexture() {
  const S = 256, c = cv(S, S), x = c.getContext('2d'), R = rng(5);
  x.fillStyle = '#1b1f24'; x.fillRect(0, 0, S, S);
  x.strokeStyle = '#0b0d10'; x.lineWidth = 3;
  for (let i = 0; i <= S; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(S, i); x.stroke(); }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${R() * 0.04})`; x.fillRect(R() * S, R() * S, 30, 2); }
  noise(x, S, S, 10, R);
  return tex(c, [6, 2]);
}

export function concrete(seed = 3, base = '#8e8a82') {
  const S = 256, c = cv(S, S), x = c.getContext('2d'), R = rng(seed);
  x.fillStyle = base; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.06})`; x.beginPath(); x.arc(R() * S, R() * S, R() * 14, 0, 7); x.fill(); }
  noise(x, S, S, 20, R);
  return tex(c, [1, 1]);
}
