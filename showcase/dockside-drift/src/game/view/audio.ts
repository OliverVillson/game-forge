/**
 * All sound is generated with WebAudio: a soft lo-fi synth loop (day, night and
 * tense variants), a station ambience (hum + muffled announcements) and SFX.
 */
export interface Settings { music: number; sfx: number; textSpeed: number }
const SKEY = 'dockside-drift:settings';
export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SKEY) ?? '{}');
    return { music: s.music ?? 0.6, sfx: s.sfx ?? 0.7, textSpeed: s.textSpeed ?? 2 };
  } catch {
    return { music: 0.6, sfx: 0.7, textSpeed: 2 };
  }
}
export function saveSettings(s: Settings) {
  try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* ignore */ }
}

type Mood = 'day' | 'night' | 'tense' | 'menu';
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

const SONGS: Record<Mood, { bpm: number; chords: number[][]; bass: number[]; swing: number; drums: boolean; arp: boolean }> = {
  // Fmaj7 Em7 Dm7 Cmaj7-ish, warm and lazy
  day: { bpm: 78, chords: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]], bass: [41, 40, 38, 36], swing: 0.12, drums: true, arp: true },
  night: { bpm: 66, chords: [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]], bass: [33, 29, 31, 28], swing: 0.1, drums: true, arp: false },
  tense: { bpm: 96, chords: [[57, 60, 64], [58, 62, 65], [57, 60, 64], [56, 59, 64]], bass: [33, 34, 33, 32], swing: 0, drums: true, arp: true },
  menu: { bpm: 70, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], bass: [36, 33, 29, 31], swing: 0.1, drums: false, arp: true },
};

class Audio {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicBus!: GainNode;
  sfxBus!: GainNode;
  ambBus!: GainNode;
  lp!: BiquadFilterNode;
  noise!: AudioBuffer;
  settings = loadSettings();
  mood: Mood = 'menu';
  private nextBeat = 0;
  private beat = 0;
  private timer: number | null = null;
  private nextAnnounce = 0;

  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx: AudioContext = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(ctx.destination);
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 2600; this.lp.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.connect(this.lp);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.ambBus = ctx.createGain(); this.ambBus.connect(this.master);
    this.applyVolumes();
    // white noise buffer
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.startAmbience();
    this.nextBeat = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 60);
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.musicBus.gain.value = this.settings.music * 0.32;
    this.sfxBus.gain.value = this.settings.sfx * 0.5;
    this.ambBus.gain.value = this.settings.sfx * 0.35;
  }
  setSettings(s: Partial<Settings>) {
    Object.assign(this.settings, s);
    saveSettings(this.settings);
    this.applyVolumes();
  }
  setMood(m: Mood) {
    if (this.mood === m) return;
    this.mood = m;
    if (this.ctx) this.lp.frequency.setTargetAtTime(m === 'night' ? 1400 : m === 'tense' ? 3200 : 2400, this.ctx.currentTime, 0.8);
  }

  // ------------------------------------------------------------- music
  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    if (document.hidden) { this.nextBeat = ctx.currentTime + 0.1; return; }
    while (this.nextBeat < ctx.currentTime + 0.25) {
      this.playStep(this.nextBeat, this.beat);
      const song = SONGS[this.mood];
      const step = 60 / song.bpm / 2; // eighth notes
      const swing = this.beat % 2 === 0 ? 1 + song.swing : 1 - song.swing;
      this.nextBeat += step * swing;
      this.beat = (this.beat + 1) % 64;
    }
    if (ctx.currentTime > this.nextAnnounce) {
      this.nextAnnounce = ctx.currentTime + 35 + Math.random() * 50;
      if (this.mood !== 'menu') this.announcement();
    }
  }

  private playStep(t: number, b: number) {
    const song = SONGS[this.mood];
    const bar = Math.floor(b / 16) % song.chords.length;
    const chord = song.chords[bar];
    const eighth = 60 / song.bpm / 2;
    if (b % 16 === 0) {
      for (const n of chord) this.pad(t, midi(n), eighth * 16, 0.05);
      this.bassNote(t, midi(song.bass[bar]), eighth * 6, 0.22);
    }
    if (b % 16 === 10) this.bassNote(t, midi(song.bass[bar] + 7), eighth * 3, 0.14);
    if (song.arp && b % 2 === 0) {
      const pattern = [0, 2, 1, 3, 2, 1, 3, 2];
      const n = chord[pattern[(b / 2) % 8] % chord.length] + 12;
      if ((b * 7) % 5 !== 0) this.pluck(t, midi(n), 0.05);
    }
    if (song.drums) {
      if (b % 8 === 0 || b % 16 === 11) this.kick(t, 0.5);
      if (b % 8 === 4) this.snare(t, 0.12);
      if (b % 2 === 1 || this.mood === 'tense') this.hat(t, b % 4 === 3 ? 0.05 : 0.03);
    }
  }

  private env(g: GainNode, t: number, a: number, peak: number, dur: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  private pad(t: number, f: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    this.env(g, t, dur * 0.25, vol, dur);
    g.connect(this.musicBus);
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
      o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  private bassNote(t: number, f: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); this.env(g, t, 0.02, vol, dur);
    o.connect(g).connect(this.musicBus); o.start(t); o.stop(t + dur + 0.05);
  }
  private pluck(t: number, f: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(400, t + 0.3);
    const g = ctx.createGain(); this.env(g, t, 0.005, vol, 0.35);
    o.connect(lp).connect(g).connect(this.musicBus); o.start(t); o.stop(t + 0.4);
  }
  private kick(t: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.15);
    const g = ctx.createGain(); this.env(g, t, 0.003, vol, 0.25);
    o.connect(g).connect(this.musicBus); o.start(t); o.stop(t + 0.3);
  }
  private noiseHit(t: number, type: BiquadFilterType, freq: number, vol: number, dur: number, bus: GainNode) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); this.env(g, t, 0.003, vol, dur);
    s.connect(f).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private snare(t: number, vol: number) { this.noiseHit(t, 'bandpass', 1800, vol, 0.18, this.musicBus); }
  private hat(t: number, vol: number) { this.noiseHit(t, 'highpass', 7000, vol, 0.05, this.musicBus); }

  // ------------------------------------------------------------- ambience
  private startAmbience() {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140;
    const g = ctx.createGain(); g.gain.value = 0.5;
    s.connect(f).connect(g).connect(this.ambBus); s.start();
    const hum = ctx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 55;
    const hg = ctx.createGain(); hg.gain.value = 0.05;
    hum.connect(hg).connect(this.ambBus); hum.start();
  }
  /** Distant PA announcement: filtered noise shaped into syllables. */
  private announcement() {
    const ctx = this.ctx!;
    let t = ctx.currentTime + 0.1;
    // chime first
    this.tone({ wave: 'sine', from: 660, dur: 0.4, vol: 0.06, delay: 0 }, this.ambBus);
    this.tone({ wave: 'sine', from: 880, dur: 0.5, vol: 0.06, delay: 0.35 }, this.ambBus);
    t += 0.9;
    const syllables = 8 + Math.floor(Math.random() * 8);
    for (let i = 0; i < syllables; i++) {
      const dur = 0.08 + Math.random() * 0.12;
      const s = ctx.createBufferSource(); s.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6; f.frequency.value = 500 + Math.random() * 900;
      const g = ctx.createGain(); this.env(g, t, 0.02, 0.22, dur);
      s.connect(f).connect(g).connect(this.ambBus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
      t += dur + (Math.random() < 0.2 ? 0.2 : 0.04);
    }
  }

  // ------------------------------------------------------------- sfx
  tone(o: { wave?: OscillatorType; from: number; to?: number; dur: number; vol?: number; delay?: number }, bus?: GainNode) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator(); osc.type = o.wave ?? 'square';
    osc.frequency.setValueAtTime(o.from, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + o.dur);
    const g = ctx.createGain(); this.env(g, t, 0.004, o.vol ?? 0.2, o.dur);
    osc.connect(g).connect(bus ?? this.sfxBus); osc.start(t); osc.stop(t + o.dur + 0.05);
  }
  play(name: string) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    switch (name) {
      case 'hover': this.tone({ wave: 'triangle', from: 1200, dur: 0.03, vol: 0.05 }); break;
      case 'click': this.tone({ wave: 'square', from: 700, to: 500, dur: 0.05, vol: 0.09 }); this.tone({ wave: 'triangle', from: 1400, dur: 0.03, vol: 0.06, delay: 0.02 }); break;
      case 'open': this.tone({ wave: 'triangle', from: 400, to: 800, dur: 0.1, vol: 0.12 }); break;
      case 'close': this.tone({ wave: 'triangle', from: 700, to: 350, dur: 0.1, vol: 0.1 }); break;
      case 'error': this.tone({ wave: 'sawtooth', from: 200, to: 130, dur: 0.18, vol: 0.1 }); break;
      case 'coin': this.tone({ wave: 'square', from: 988, dur: 0.07, vol: 0.1 }); this.tone({ wave: 'square', from: 1319, dur: 0.18, vol: 0.1, delay: 0.07 }); break;
      case 'tick': this.tone({ wave: 'square', from: 1700 + Math.random() * 200, dur: 0.025, vol: 0.04 }); break;
      case 'clank':
        this.tone({ wave: 'square', from: 180, to: 90, dur: 0.12, vol: 0.18 });
        this.noiseHit(t, 'bandpass', 2400, 0.25, 0.12, this.sfxBus);
        this.tone({ wave: 'triangle', from: 1240, dur: 0.25, vol: 0.05, delay: 0.02 });
        break;
      case 'whoosh': {
        const s = ctx.createBufferSource(); s.buffer = this.noise;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
        f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(3000, t + 1.2);
        const g = ctx.createGain(); this.env(g, t, 0.3, 0.5, 1.6);
        s.connect(f).connect(g).connect(this.sfxBus); s.start(t); s.stop(t + 1.7);
        this.tone({ wave: 'sawtooth', from: 60, to: 140, dur: 1.2, vol: 0.06 });
        break;
      }
      case 'land': this.noiseHit(t, 'lowpass', 400, 0.5, 0.4, this.sfxBus); this.tone({ wave: 'sine', from: 90, to: 50, dur: 0.3, vol: 0.25 }); break;
      case 'steam': this.noiseHit(t, 'highpass', 3000, 0.12, 0.6, this.sfxBus); break;
      case 'research': [0, 4, 7, 12, 16].forEach((n, i) => this.tone({ wave: 'triangle', from: midi(72 + n), dur: 0.25, vol: 0.12, delay: i * 0.09 })); this.tone({ wave: 'sine', from: midi(96), dur: 0.6, vol: 0.05, delay: 0.45 }); break;
      case 'event': this.tone({ wave: 'triangle', from: 523, dur: 0.12, vol: 0.12 }); this.tone({ wave: 'triangle', from: 392, dur: 0.2, vol: 0.12, delay: 0.12 }); break;
      case 'alarm': for (let i = 0; i < 3; i++) this.tone({ wave: 'square', from: 880, to: 660, dur: 0.18, vol: 0.08, delay: i * 0.22 }); break;
      case 'heart': [0, 5, 9].forEach((n, i) => this.tone({ wave: 'sine', from: midi(76 + n), dur: 0.2, vol: 0.1, delay: i * 0.08 })); break;
      case 'blip': this.tone({ wave: 'square', from: 1500 + Math.random() * 400, dur: 0.02, vol: 0.025 }); break;
      case 'build': this.play('clank'); this.tone({ wave: 'square', from: 523, to: 1046, dur: 0.2, vol: 0.08, delay: 0.15 }); break;
      case 'day': this.tone({ wave: 'triangle', from: 392, dur: 0.25, vol: 0.12 }); this.tone({ wave: 'triangle', from: 523, dur: 0.4, vol: 0.12, delay: 0.2 }); break;
      case 'fanfare': [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => this.tone({ wave: 'square', from: midi(67 + n), dur: 0.16, vol: 0.08, delay: i * 0.12 })); break;
      default: this.tone({ wave: 'square', from: 800, dur: 0.04, vol: 0.06 });
    }
  }
}

export const audio = new Audio();
