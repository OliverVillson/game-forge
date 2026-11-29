/**
 * Procedural retro sound effects made with the Web Audio API: no audio files.
 * sfx.play('coin') etc. Presets cover common actions; sfx.tone() makes custom ones.
 */
type Wave = OscillatorType;
interface Tone { wave?: Wave; from: number; to?: number; dur: number; vol?: number; delay?: number }

const PRESETS: Record<string, Tone[]> = {
  click: [{ wave: 'square', from: 900, to: 700, dur: 0.04, vol: 0.15 }],
  coin: [{ wave: 'square', from: 990, dur: 0.06, vol: 0.18 }, { wave: 'square', from: 1320, dur: 0.12, vol: 0.18, delay: 0.06 }],
  plant: [{ wave: 'triangle', from: 300, to: 180, dur: 0.1, vol: 0.3 }],
  water: [{ wave: 'sine', from: 600, to: 1200, dur: 0.15, vol: 0.15 }],
  harvest: [{ wave: 'square', from: 520, to: 1040, dur: 0.12, vol: 0.18 }],
  error: [{ wave: 'sawtooth', from: 180, to: 120, dur: 0.18, vol: 0.15 }],
  stamp: [{ wave: 'square', from: 140, to: 60, dur: 0.08, vol: 0.35 }],
  paper: [{ wave: 'triangle', from: 1400, to: 900, dur: 0.05, vol: 0.08 }],
  levelup: [0, 1, 2, 3].map((i) => ({ wave: 'square' as Wave, from: 523 * Math.pow(1.26, i), dur: 0.09, vol: 0.15, delay: i * 0.08 })),
  day: [{ wave: 'triangle', from: 392, dur: 0.2, vol: 0.2 }, { wave: 'triangle', from: 523, dur: 0.3, vol: 0.2, delay: 0.18 }],
  hurt: [{ wave: 'sawtooth', from: 400, to: 80, dur: 0.2, vol: 0.2 }],
};

class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;
  unlock() {
    if (!this.ctx && typeof AudioContext !== 'undefined') this.ctx = new AudioContext();
    void this.ctx?.resume();
  }
  tone(t: Tone) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const start = ctx.currentTime + (t.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = t.wave ?? 'square';
    osc.frequency.setValueAtTime(t.from, start);
    if (t.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, t.to), start + t.dur);
    gain.gain.setValueAtTime(t.vol ?? 0.2, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + t.dur + 0.02);
  }
  /** Play a preset: click, coin, plant, water, harvest, error, stamp, paper, levelup, day, hurt. */
  play(name: string) {
    for (const t of PRESETS[name] ?? PRESETS.click) this.tone(t);
  }
  /** Add or replace a preset. */
  define(name: string, tones: Tone[]) {
    PRESETS[name] = tones;
  }
}

export const sfx = new Sfx();
