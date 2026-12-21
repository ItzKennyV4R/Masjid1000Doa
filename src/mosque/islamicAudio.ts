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
  private isPlaying = false;
  private fadeTimer: number | null = null;
  private readonly targetVolume = 0.42;

  private ensureAudio(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const el = new Audio(AUDIO_URL);
    el.loop = true;
    el.autoplay = true;
    el.preload = 'auto';
    el.setAttribute('playsinline', 'true');
    el.volume = 0.08;
    this.audio = el;
    return el;
  }

  private clearFade() {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private fadeTo(target: number, durationMs = 600, onDone?: () => void) {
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
    if (this.isPlaying && !el.paused) {
      return true;
    }
    try {
      el.muted = false;
      await el.play();
      this.isPlaying = true;
      this.fadeTo(this.targetVolume, 600);
      return true;
    } catch {
      this.isPlaying = false;
      return false;
    }
  }

  public stop() {
    this.isPlaying = false;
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
    this.isPlaying = false;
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
