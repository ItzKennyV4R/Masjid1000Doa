/**
 * Warm, Peaceful & Welcoming Islamic Ambient Music Player
 *
 * Uses a native HTMLAudioElement (<audio autoplay loop>) backed by the seamless
 * G Major Harp/Qanun ambient loop (/audio/islamic-ambient.wav) so browsers can
 * autoplay immediately whenever permitted, with smooth fade-in/fade-out and clean
 * disposal upon entering the mosque.
 */

const AUDIO_URL = '/audio/islamic-ambient.wav';

export class IslamicAmbientPlayer {
  private audio: HTMLAudioElement | null = null;
  private isMuted = false;
  private fadeTimer: number | null = null;
  private readonly targetVolume = 0.42;

  private ensureAudio(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const el = new Audio(AUDIO_URL);
    el.loop = true;
    el.autoplay = true;
    el.preload = 'auto';
    el.volume = 0;
    this.audio = el;
    return el;
  }

  private clearFade() {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private fadeTo(target: number, durationMs = 700, onDone?: () => void) {
    const el = this.audio;
    if (!el) return;
    this.clearFade();
    const startVol = el.volume;
    const steps = Math.max(1, Math.round(durationMs / 35));
    let step = 0;
    this.fadeTimer = window.setInterval(() => {
      step++;
      const t = Math.min(1, step / steps);
      el.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * t));
      if (t >= 1) {
        this.clearFade();
        onDone?.();
      }
    }, 35);
  }

  public async start(): Promise<boolean> {
    if (this.isMuted) return false;
    const el = this.ensureAudio();
    if (!el.paused && el.volume > 0.01) {
      return true;
    }
    try {
      await el.play();
      this.fadeTo(this.targetVolume, 800);
      return true;
    } catch {
      // Browser autoplay policy blocked unmuted playback before first interaction
      return false;
    }
  }

  public stop() {
    if (!this.audio) return;
    const el = this.audio;
    this.fadeTo(0, 450, () => {
      try {
        el.pause();
      } catch {
        // Ignore pause errors
      }
    });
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
    this.clearFade();
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.audio = null;
    }
  }
}
