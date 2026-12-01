/**
 * 100% Offline Web Audio API Robotics Sound Synthesizer.
 * Zero external audio files or network dependencies.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delaySec = 0,
    endFreq?: number
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, endFreq),
        now + durationSec
      );
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playMove(): void {
    this.playTone(260, 0.09, 'triangle', 0.07, 0, 340);
  }

  playTurn(): void {
    this.playTone(420, 0.07, 'sine', 0.06, 0, 520);
  }

  playLook(foundPath: boolean): void {
    this.playTone(foundPath ? 660 : 320, 0.06, 'sine', 0.045);
  }

  playCrash(): void {
    this.playTone(180, 0.24, 'sawtooth', 0.09, 0, 65);
    this.playTone(120, 0.22, 'square', 0.05, 0.04, 55);
  }

  playWin(optimal: boolean): void {
    const notes = optimal
      ? [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
      : [440, 554.37, 659.25]; // A4 C#5 E5
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.09, idx * 0.09);
    });
  }

  playClick(): void {
    this.playTone(540, 0.04, 'sine', 0.04);
  }

  playIntroStinger(): void {
    const chord = [261.63, 392.0, 523.25, 659.25, 783.99]; // C4 G4 C5 E5 G5
    chord.forEach((freq, idx) => {
      this.playTone(freq, 0.28, 'triangle', 0.065, idx * 0.075);
    });
  }

  playLessonStamp(): void {
    this.playTone(587.33, 0.09, 'triangle', 0.07, 0, 783.99); // D5 -> G5
    this.playTone(1046.5, 0.14, 'sine', 0.075, 0.065); // C6 crisp chime
  }

  playHeatReleaseStinger(): void {
    const fanfare = [523.25, 698.46, 783.99, 1046.5]; // C5 F5 G5 C6
    fanfare.forEach((freq, idx) => {
      this.playTone(
        freq,
        idx === fanfare.length - 1 ? 0.42 : 0.18,
        'triangle',
        0.095,
        idx * 0.1
      );
    });
  }
}

export const soundEngine = new SoundEngine();
