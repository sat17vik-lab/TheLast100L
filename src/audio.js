// Procedural audio — wind, sirens, district ambience, radio, UI, music.
// Everything is synthesised with WebAudio, so the game needs no audio files.
export class Audio {
  constructor() { this.ok = false; this.vol = 0.8; }
  init() {
    if (this.ok) { this.ctx.resume(); return; }
    try {
      const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = C.createGain(); this.master.gain.value = this.vol; this.master.connect(C.destination);
      this.sfx = C.createGain(); this.sfx.connect(this.master);
      this.amb = C.createGain(); this.amb.gain.value = 1; this.amb.connect(this.master);
      this.mus = C.createGain(); this.mus.gain.value = 0.35; this.mus.connect(this.master);
      const len = C.sampleRate * 2; const b = C.createBuffer(1, len, C.sampleRate); const d = b.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      this.brown = b;
      const wb = C.createBuffer(1, len, C.sampleRate); const wd = wb.getChannelData(0); for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1; this.white = wb;
      // wind bed
      this.wind = this.loopNoise(this.brown, 'lowpass', 500, 0.5, this.amb);
      const lfo = C.createOscillator(); lfo.frequency.value = 0.07; const lg = C.createGain(); lg.gain.value = 300; lfo.connect(lg); lg.connect(this.wind.f.frequency); lfo.start();
      // district beds
      this.hum = this.osc('sawtooth', 55, 0, this.amb, 'lowpass', 180);
      this.hum2 = this.osc('square', 110.5, 0, this.amb, 'lowpass', 300);
      this.crowd = this.loopNoise(this.white, 'bandpass', 900, 0, this.amb); this.crowd.f.Q.value = 0.8;
      const cl = C.createOscillator(); cl.frequency.value = 0.6; const cg = C.createGain(); cg.gain.value = 400; cl.connect(cg); cg.connect(this.crowd.f.frequency); cl.start();
      this.room = this.osc('sine', 60, 0, this.amb, 'lowpass', 200);
      this.leakN = this.loopNoise(this.white, 'highpass', 2500, 0, this.amb);
      this.music();
      this.ok = true;
      this.sirenTimer = 6; this.beepTimer = 1;
    } catch (e) { console.warn('audio off', e); }
  }
  setVolume(v) { this.vol = v; if (this.ok) this.master.gain.value = v; }
  loopNoise(buf, type, freq, gain, dest) {
    const C = this.ctx, s = C.createBufferSource(); s.buffer = buf; s.loop = true;
    const f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = C.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(dest); s.start();
    return { s, f, g };
  }
  osc(type, freq, gain, dest, ft, ff) {
    const C = this.ctx, o = C.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = C.createGain(); g.gain.value = gain; let n = o;
    if (ft) { const f = C.createBiquadFilter(); f.type = ft; f.frequency.value = ff; o.connect(f); n = f; }
    n.connect(g); g.connect(dest); o.start(); return { o, g };
  }
  ramp(param, v, t = 0.5) { if (!this.ok) return; param.cancelScheduledValues(this.ctx.currentTime); param.setTargetAtTime(v, this.ctx.currentTime, t); }

  // per-frame ambience mixing by player location
  update(dt, ctx) {
    if (!this.ok) return;
    const { pos, inside, night, factoryOn, leakNear, tension, cinematic } = ctx;
    const d = (x, z) => Math.hypot(pos.x - x, pos.z - z);
    const near = (x, z, r) => Math.max(0, 1 - d(x, z) / r);
    this.ramp(this.wind.g.gain, inside ? 0.03 : 0.35 + night * 0.1, 1);
    this.ramp(this.hum.g.gain, inside ? 0 : near(64, -80, 70) * 0.18 * factoryOn, 0.6);
    this.ramp(this.hum2.g.gain, inside ? 0 : near(64, -80, 50) * 0.04 * factoryOn, 0.6);
    this.ramp(this.crowd.g.gain, inside ? 0 : Math.max(near(-30, 66, 40), near(-62, 44, 30), near(0, 8, 25) * (ctx.protest ? 2 : 0.3), near(-55, -55, 35) * 0.6) * 0.09, 0.6);
    this.ramp(this.room.g.gain, inside ? 0.12 : 0, 0.5);
    this.ramp(this.leakN.g.gain, leakNear * 0.12, 0.3);
    this.ramp(this.mus.gain, cinematic ? 0.55 : 0.18 + tension * 0.22, 2);
    // distant sirens
    this.sirenTimer -= dt;
    if (this.sirenTimer < 0) { this.sirenTimer = 14 + Math.random() * 22 - tension * 8; if (!inside) this.siren(0.05 + tension * 0.05); }
    // hospital monitor beeps
    this.beepTimer -= dt;
    if (this.beepTimer < 0) { this.beepTimer = 1.1; const n = near(-62, -62, 22); if (n > 0 && !inside) this.tone(1046, 0.08, n * 0.06, 'sine'); }
  }

  tone(f, dur, vol, type = 'sine', when = 0, dest = this.sfx) {
    if (!this.ok) return; const C = this.ctx, t = C.currentTime + when;
    const o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  noiseBurst(dur, vol, type = 'lowpass', freq = 800, when = 0) {
    if (!this.ok) return; const C = this.ctx, t = C.currentTime + when;
    const s = C.createBufferSource(); s.buffer = this.white; const f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = C.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur);
  }
  step(land) { this.noiseBurst(land ? 0.2 : 0.09, land ? 0.35 : 0.16, 'lowpass', 500 + Math.random() * 400); }
  click() { this.tone(1800, 0.05, 0.08, 'triangle'); }
  hover() { this.tone(2400, 0.03, 0.03, 'sine'); }
  confirm() { this.tone(660, 0.12, 0.12, 'triangle'); this.tone(990, 0.2, 0.1, 'triangle', 0.08); }
  deny() { this.tone(180, 0.2, 0.15, 'square'); }
  pour() { this.noiseBurst(1.2, 0.18, 'bandpass', 1400); this.noiseBurst(0.8, 0.1, 'bandpass', 2400, 0.2); }
  alert(sev = 'warn') {
    if (sev === 'crit') { for (let i = 0; i < 3; i++) { this.tone(880, 0.18, 0.14, 'square', i * 0.25); this.tone(660, 0.18, 0.12, 'square', i * 0.25 + 0.12); } }
    else { this.tone(740, 0.15, 0.1, 'triangle'); this.tone(990, 0.25, 0.08, 'triangle', 0.12); }
  }
  radio(dur = 1.2) { this.noiseBurst(0.25, 0.12, 'bandpass', 2000); this.noiseBurst(dur, 0.04, 'bandpass', 1500, 0.2); this.tone(1200, 0.06, 0.05, 'square', dur + 0.2); }
  siren(vol = 0.06) {
    if (!this.ok) return; const C = this.ctx, t = C.currentTime;
    const o = C.createOscillator(); o.type = 'sawtooth'; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
    const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 1); g.gain.linearRampToValueAtTime(0, t + 7);
    for (let i = 0; i < 7; i++) { o.frequency.setValueAtTime(600, t + i); o.frequency.linearRampToValueAtTime(900, t + i + 0.5); o.frequency.linearRampToValueAtTime(600, t + i + 1); }
    o.connect(f); f.connect(g); g.connect(this.amb); o.start(t); o.stop(t + 7.2);
  }
  heartbeat(n = 6, gap = 0.9) { for (let i = 0; i < n; i++) { this.tone(55, 0.18, 0.5, 'sine', i * gap); this.tone(48, 0.2, 0.4, 'sine', i * gap + 0.22); } }
  piano(notes, gap = 0.9) { notes.forEach((n, i) => { const f = 440 * Math.pow(2, (n - 69) / 12); this.tone(f, 2.5, 0.12, 'sine', i * gap, this.mus); this.tone(f * 2, 1.2, 0.03, 'sine', i * gap, this.mus); }); }
  truck(dur = 6) { if (!this.ok) return; const C = this.ctx, t = C.currentTime; const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(40, t); o.frequency.linearRampToValueAtTime(70, t + dur * 0.5); o.frequency.linearRampToValueAtTime(30, t + dur);
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 200; const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 1); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur); }
  // slow ambient pad — minor chords cycling
  music() {
    const C = this.ctx; const chords = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]];
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.connect(this.mus);
    const voices = [0, 1, 2, 3].map(() => { const o = C.createOscillator(); o.type = 'sawtooth'; const o2 = C.createOscillator(); o2.type = 'sawtooth'; o2.detune.value = 9; const g = C.createGain(); g.gain.value = 0.035; o.connect(g); o2.connect(g); g.connect(f); o.start(); o2.start(); return { o, o2 }; });
    let i = 0;
    const next = () => { const ch = chords[i++ % chords.length]; voices.forEach((v, k) => { const fr = 440 * Math.pow(2, (ch[k] - 69) / 12); v.o.frequency.setTargetAtTime(fr, C.currentTime, 1.5); v.o2.frequency.setTargetAtTime(fr, C.currentTime, 1.5); }); };
    next(); setInterval(next, 9000);
    this.musFilter = f;
  }
  setMood(m) { if (!this.ok) return; this.ramp(this.musFilter.frequency, m === 'final' ? 380 : m === 'tense' ? 1400 : 900, 2); }
}
