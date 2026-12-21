/**
 * Warm, Peaceful & Welcoming Islamic Ambient Music (G Major Nasyid / Acoustic Harp)
 *
 * Pure Web Audio API synthesizer crafted exclusively for the Character Customizer screen:
 *  - Warm, uplifting chord progression (Gmaj7 -> Em7 -> Cmaj9 -> Dsus4)
 *  - Bright, gentle plucked Harp / Qanun arpeggios & soft warm Rhodes-like pad
 *  - Clean, light room reverb (no dark drone, no eerie wind noise)
 *  - Defaults to ON; user can toggle ON/OFF anytime; stops cleanly when entering the mosque.
 */

// Warm G Major peaceful notes (Hz)
const NOTE = {
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
} as const;

type NoteKey = keyof typeof NOTE;

interface BarDef {
  pad: NoteKey[];
  melody: Array<{ note: NoteKey; offsetBeats: number; vel?: number }>;
}

// 4 warm, uplifting, welcoming 4-beat bars (~11.5s seamless loop at 84 BPM)
const BARS: BarDef[] = [
  {
    // Gmaj7 — warm, bright, welcoming
    pad: ['G3', 'B3', 'D4', 'Fs4'],
    melody: [
      { note: 'G4', offsetBeats: 0.0, vel: 0.85 },
      { note: 'B4', offsetBeats: 0.5, vel: 0.72 },
      { note: 'D5', offsetBeats: 1.0, vel: 0.88 },
      { note: 'B4', offsetBeats: 2.0, vel: 0.75 },
      { note: 'A4', offsetBeats: 2.5, vel: 0.7 },
      { note: 'G4', offsetBeats: 3.0, vel: 0.8 },
    ],
  },
  {
    // Em7 — calm & serene
    pad: ['G3', 'B3', 'E4', 'G4'],
    melody: [
      { note: 'E5', offsetBeats: 0.0, vel: 0.85 },
      { note: 'D5', offsetBeats: 1.0, vel: 0.78 },
      { note: 'B4', offsetBeats: 1.5, vel: 0.72 },
      { note: 'G4', offsetBeats: 2.0, vel: 0.8 },
      { note: 'A4', offsetBeats: 3.0, vel: 0.75 },
      { note: 'B4', offsetBeats: 3.5, vel: 0.72 },
    ],
  },
  {
    // Cmaj9 — open, peaceful, hopeful
    pad: ['C4', 'E4', 'G4', 'D5'],
    melody: [
      { note: 'C5', offsetBeats: 0.0, vel: 0.86 },
      { note: 'D5', offsetBeats: 0.5, vel: 0.76 },
      { note: 'E5', offsetBeats: 1.0, vel: 0.9 },
      { note: 'D5', offsetBeats: 2.0, vel: 0.8 },
      { note: 'C5', offsetBeats: 2.5, vel: 0.72 },
      { note: 'B4', offsetBeats: 3.0, vel: 0.78 },
    ],
  },
  {
    // Dsus4 -> D — gentle resolution back to G
    pad: ['A3', 'D4', 'G4', 'A4'],
    melody: [
      { note: 'A4', offsetBeats: 0.0, vel: 0.82 },
      { note: 'D5', offsetBeats: 0.5, vel: 0.76 },
      { note: 'G5', offsetBeats: 1.0, vel: 0.72 },
      { note: 'D5', offsetBeats: 2.0, vel: 0.82 },
      { note: 'B4', offsetBeats: 2.5, vel: 0.74 },
      { note: 'A4', offsetBeats: 3.0, vel: 0.76 },
    ],
  },
];

function createLightRoomImpulse(ctx: AudioContext, durationSec = 1.5): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const decay = Math.pow(1 - t, 3.2);
      const white = Math.random() * 2 - 1;
      lp = lp * 0.65 + white * 0.35;
      data[i] = lp * decay * 0.42;
    }
  }
  return buffer;
}

export class IslamicAmbientPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;

  private isPlaying = false;
  private isMuted = false;
  private barIdx = 0;
  private timerId: number | null = null;

  private readonly targetVolume = 0.24;
  private readonly beatSec = 0.72; // ~83 BPM light, pleasant, peaceful tempo

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(ctx.destination);

    const dry = ctx.createGain();
    dry.gain.value = 0.78;
    dry.connect(master);

    // Light, clean room reverb (never dark or cavernous)
    const convolver = ctx.createConvolver();
    convolver.buffer = createLightRoomImpulse(ctx, 1.5);
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    convolver.connect(wet);
    wet.connect(master);

    this.ctx = ctx;
    this.masterGain = master;
    this.dryBus = dry;
    this.wetBus = convolver as unknown as GainNode;
    return ctx;
  }

  /** Soft, warm electric-piano / choir-like chord pad */
  private playWarmPadChord(notes: NoteKey[], startAt: number, durSec: number) {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    const ctx = this.ctx;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, startAt);
    filter.Q.value = 0.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(0.11, startAt + 0.55);
    env.gain.setValueAtTime(0.095, startAt + Math.max(0.7, durSec - 0.5));
    env.gain.exponentialRampToValueAtTime(0.0001, startAt + durSec + 0.35);

    filter.connect(env);
    env.connect(this.dryBus);
    env.connect(this.wetBus);

    for (const key of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(NOTE[key], startAt);
      const g = ctx.createGain();
      g.gain.value = 0.25;
      osc.connect(g);
      g.connect(filter);
      osc.start(startAt);
      osc.stop(startAt + durSec + 0.4);
    }
  }

  /** Bright, peaceful plucked Harp / Qanun note */
  private playHarpNote(freq: number, startAt: number, vel = 0.8) {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    const ctx = this.ctx;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startAt);
    osc2.frequency.setValueAtTime(freq * 2, startAt);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, startAt);
    filter.frequency.exponentialRampToValueAtTime(900, startAt + 1.1);
    filter.Q.value = 0.7;

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    g1.gain.value = 0.78;
    g2.gain.value = 0.16;

    const env = ctx.createGain();
    const peak = 0.22 * vel;
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(peak, startAt + 0.012);
    env.gain.exponentialRampToValueAtTime(peak * 0.28, startAt + 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, startAt + 1.45);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(filter);
    g2.connect(filter);
    filter.connect(env);
    env.connect(this.dryBus);
    env.connect(this.wetBus);

    osc1.start(startAt);
    osc2.start(startAt);
    osc1.stop(startAt + 1.5);
    osc2.stop(startAt + 1.5);
  }

  private scheduleNextBar = () => {
    if (!this.isPlaying || !this.ctx) return;
    const bar = BARS[this.barIdx % BARS.length];
    const barDur = 4 * this.beatSec;
    const now = this.ctx.currentTime + 0.04;

    this.playWarmPadChord(bar.pad, now, barDur);
    for (const item of bar.melody) {
      this.playHarpNote(NOTE[item.note], now + item.offsetBeats * this.beatSec, item.vel ?? 0.8);
    }

    this.barIdx = (this.barIdx + 1) % BARS.length;
    this.timerId = window.setTimeout(this.scheduleNextBar, barDur * 1000);
  };

  public async start(): Promise<boolean> {
    if (this.isMuted) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (ctx.state !== 'running') return false;

    if (!this.isPlaying) {
      this.isPlaying = true;
      this.scheduleNextBar();
    }

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(this.targetVolume, now + 0.9);
    return true;
  }

  public stop() {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.55);
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.stop();
    } else {
      void this.start();
    }
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.dryBus = null;
      this.wetBus = null;
    }
  }
}
