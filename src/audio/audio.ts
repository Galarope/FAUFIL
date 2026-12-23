import type { Settings } from '../save/save';

/** Demi-tons d'une gamme pentatonique majeure, dans la tonalité courante. */
const PENTA = [0, 2, 4, 7, 9];
const CHORDS = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];

/** Sons et musique entièrement synthétisés : aucun fichier audio. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private music!: GainNode; private wet!: ConvolverNode; private noise!: AudioBuffer;
  private vol = { master: 0.8, music: 0.6, sfx: 0.8 };
  private step = 0; private nextTime = 0; private pattern: number[] = [];
  private hum: { o: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;
  /** 0 = calme, 1 = danger : ajoute les couches rythmiques. */
  intensity = 0;
  key = 0;
  private muffled = false; private lowpass!: BiquadFilterNode;

  /** À appeler après un geste du joueur (règle des navigateurs). */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext; if (!AC) return;
    const c = this.ctx = new AC(), g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.master = g(1, comp); this.sfx = g(1, this.master);
    this.lowpass = c.createBiquadFilter(); this.lowpass.type = 'lowpass'; this.lowpass.frequency.value = 18000; this.lowpass.connect(this.master);
    this.music = g(1, this.lowpass);
    const len = c.sampleRate * 2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.wet = c.createConvolver(); this.wet.buffer = ir; this.wet.connect(g(0.32, this.master));
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const o = c.createOscillator(), f = c.createBiquadFilter(), hg = g(0, this.sfx);
    o.type = 'sawtooth'; o.frequency.value = 60; f.type = 'lowpass'; f.frequency.value = 220; o.connect(f).connect(hg); o.start();
    this.hum = { o, g: hg, f };
    this.applyVolumes(); this.newPattern(1); this.nextTime = c.currentTime + 0.1;
    setInterval(() => this.schedule(), 40);
    document.addEventListener('visibilitychange', () => { void (document.hidden ? c.suspend() : c.resume()); });
  }

  setVolumes(s: Settings) { this.vol = { master: s.master, music: s.music, sfx: s.sfx }; this.applyVolumes(); }
  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.03); this.music.gain.setTargetAtTime(this.vol.music * 0.55, t, 0.03); this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.03);
  }
  /** Étouffe la musique (pause, plongée). */
  muffle(on: boolean) {
    if (!this.ctx || on === this.muffled) return;
    this.muffled = on; this.lowpass.frequency.setTargetAtTime(on ? 650 : 18000, this.ctx.currentTime, 0.06);
  }

  // ——— Briques ———
  private hz(semi: number) { return 293.66 * Math.pow(2, (semi + this.key) / 12); }
  private tone(freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: number, out: AudioNode = this.sfx, wet = 0) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(out); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.wet); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  private hiss(t: number, dur: number, vol: number, f0: number, f1: number, q = 1, type: BiquadFilterType = 'bandpass', out: AudioNode = this.sfx) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  }
  /** Lame de boîte à musique. */
  private pluck(semi: number, t: number, vol: number, out: AudioNode = this.music, dur = 1.5) {
    const f = this.hz(semi);
    this.tone(f, t, dur, vol, 'sine', undefined, out, 0.5); this.tone(f * 3.01, t, dur * 0.35, vol * 0.3, 'sine', undefined, out); this.tone(f * 6.2, t, 0.07, vol * 0.18, 'sine', undefined, out);
  }

  // ——— Musique ———
  newPattern(seed: number) {
    let s = seed >>> 0; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    this.pattern = Array.from({ length: 32 }, (_, i) => (r() < (i % 4 === 0 ? 0.92 : i % 2 ? 0.28 : 0.6) ? Math.floor(r() * 8) : -1));
  }
  private schedule() {
    const c = this.ctx!; if (c.state !== 'running') { return; }
    if (this.nextTime < c.currentTime - 0.3) this.nextTime = c.currentTime + 0.05;
    while (this.nextTime < c.currentTime + 0.14) {
      const i = this.step, t = this.nextTime, bar = Math.floor(i / 16) % 8, ch = CHORDS[[0, 1, 2, 3, 0, 2, 1, 3][bar]], s = i % 16, k = this.intensity;
      const note = this.pattern[(i + (bar > 3 ? 8 : 0)) % 32];
      if (note >= 0) this.pluck(PENTA[note % 5] + 12 * Math.floor(note / 5) + (s % 8 === 0 ? ch[0] % 12 : 0) * 0, t, 0.13);
      if (s % 8 === 0) { for (const n of ch) this.pluck(n - 12, t + 0.012 * n, 0.07, this.music, 2.4); this.tone(this.hz(ch[0] - 24), t, 0.9, 0.2, 'triangle', undefined, this.music); }
      if (s === 6 || s === 14) this.tone(this.hz(ch[2] - 24), t, 0.35, 0.12, 'triangle', undefined, this.music);
      // Machine à coudre : le tac-tac suit le danger.
      if (k > 0.05 && s % 2 === 0) { this.hiss(t, 0.035, 0.1 * k, s % 4 ? 5200 : 2600, 1800, 3, 'bandpass', this.music); }
      if (k > 0.45 && s % 2) this.hiss(t, 0.02, 0.07 * k, 7500, 5200, 4, 'bandpass', this.music);
      if (k > 0.3 && s % 8 === 0) this.tone(105, t, 0.17, 0.32 * k, 'sine', 42, this.music);
      if (k > 0.65 && s % 4 === 2) this.tone(this.hz(ch[s % 3] - 12), t, 0.12, 0.07, 'square', undefined, this.music);
      this.step++; this.nextTime += 60 / (92 + k * 16) / 4;
    }
  }

  // ——— Effets ———
  /** Glissement continu de l'aiguille, étouffé sous la toile. */
  glide(speed: number, under: boolean, on: boolean) {
    if (!this.ctx || !this.hum) return;
    const t = this.ctx.currentTime;
    this.hum.g.gain.setTargetAtTime(on ? (under ? 0.1 : 0.022) : 0, t, 0.05);
    this.hum.o.frequency.setTargetAtTime(under ? 48 + speed : 70 + speed * 4, t, 0.05); this.hum.f.frequency.setTargetAtTime(under ? 160 : 520, t, 0.05);
  }
  play(name: 'dive' | 'leap' | 'land' | 'coin' | 'cut' | 'hurt' | 'snip' | 'aim' | 'stuck' | 'slam' | 'hop' | 'clang' | 'bump' | 'mend' | 'pierce' | 'unravel' | 'tear' | 'ui' | 'hover' | 'pick' | 'win' | 'lose' | 'boss' | 'stitch' | 'heal', k = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, T = (...a: Parameters<Audio['tone']>) => this.tone(...a), H = (...a: Parameters<Audio['hiss']>) => this.hiss(...a);
    switch (name) {
      case 'stitch': H(t, 0.018, 0.035, 3800 + Math.random() * 900, 2400, 5); break;
      case 'dive': H(t, 0.2, 0.3, 1900, 260, 1.2); T(330, t, 0.2, 0.13, 'sine', 95); break;
      case 'leap': H(t, 0.22, 0.24, 500, 3600, 1.4); T(190, t, 0.24, 0.17, 'triangle', 420 + k * 420); break;
      case 'land': T(130, t, 0.13, 0.12 + k * 0.2, 'sine', 55); H(t, 0.07, 0.1 + k * 0.1, 900, 300); break;
      case 'coin': T(this.hz(24 + PENTA[Math.floor(Math.random() * 5)]), t, 0.16, 0.075, 'triangle', undefined, this.sfx, 0.3); H(t, 0.02, 0.09, 5200, 3600, 4); break;
      case 'cut': H(t, 0.09, 0.4, 5200, 1500, 2, 'highpass'); T(620, t, 0.32, 0.12, 'sawtooth', 130); break;
      case 'hurt': T(200, t, 0.36, 0.34, 'sawtooth', 48); H(t, 0.2, 0.4, 2600, 250); T(1250, t, 0.4, 0.09, 'sine', 1180, this.sfx, 0.6); break;
      case 'aim': T(1500, t, 0.07, 0.07, 'square'); T(1500, t + 0.13, 0.07, 0.07, 'square'); H(t, 0.4, 0.09, 3800, 5600, 6); break;
      case 'snip': H(t, 0.13, 0.5, 8200, 2300, 1.5); T(2700, t, 0.16, 0.12, 'triangle', 1500, this.sfx, 0.4); break;
      case 'stuck': T(140, t, 0.2, 0.34, 'triangle', 60); T(840, t, 0.45, 0.07, 'sine', 800, this.sfx, 0.5); break;
      case 'hop': T(230, t, 0.18, 0.13, 'sine', 490); break;
      case 'slam': T(115, t, 0.5, 0.55, 'sine', 32); H(t, 0.25, 0.32, 750, 110, 0.8); T(1080, t, 0.6, 0.06, 'sine', 1060, this.sfx, 0.6); break;
      case 'clang': T(1420, t, 0.5, 0.12, 'triangle', 1390, this.sfx, 0.5); T(2270, t, 0.3, 0.07, 'sine'); break;
      case 'bump': T(280, t, 0.12, 0.2, 'triangle', 540); H(t, 0.04, 0.16, 2400, 1000, 2); break;
      case 'pierce': H(t, 0.08, 0.28, 3000, 900); this.pluck(12 + PENTA[Math.min(4, k)], t, 0.16, this.sfx, 0.5); break;
      case 'mend': [0, 4, 7, 12].forEach((n, i) => this.pluck(n + 12, t + i * 0.06, 0.15, this.sfx, 1)); break;
      case 'unravel': H(t, 0.06, 0.055, 1500, 800, 3); break;
      case 'tear': H(t, 0.5, 0.36, 700, 3200, 0.8); H(t + 0.1, 0.35, 0.22, 2000, 500, 0.8); break;
      case 'hover': T(this.hz(12), t, 0.05, 0.04, 'triangle'); break;
      case 'ui': T(this.hz(7), t, 0.12, 0.1, 'triangle'); H(t, 0.03, 0.1, 3200, 2000, 3); break;
      case 'pick': [0, 7, 12, 16].forEach((n, i) => this.pluck(n + 12, t + i * 0.05, 0.14, this.sfx, 1.2)); break;
      case 'heal': [7, 12, 19].forEach((n, i) => this.pluck(n + 12, t + i * 0.08, 0.13, this.sfx, 1)); break;
      case 'boss': T(98, t, 0.9, 0.4, 'sawtooth', 41); H(t, 0.5, 0.4, 6200, 900, 1); [0, 3, 6].forEach(n => this.pluck(n, t, 0.12, this.sfx)); break;
      case 'win': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.pluck(n + 7, t + i * 0.09, 0.17, this.sfx, 2.2)); break;
      case 'lose': [12, 8, 5, 0, -4].forEach((n, i) => this.pluck(n, t + i * 0.18, 0.17, this.sfx, 2)); break;
    }
  }
  /** Boucle fermée : arpège qui monte d'un degré à chaque cran de ferveur. */
  loop(combo: number, captured: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, d = Math.max(0, combo - 1);
    this.hiss(t, 0.28, 0.2, 700, 4200, 1.5);
    for (let i = 0; i < 3 + Math.min(4, captured); i++) { const n = d + i * 2; this.pluck(PENTA[n % 5] + 12 * Math.floor(n / 5), t + i * 0.055, 0.2, this.sfx, 1.3); }
  }
}
