import type { BiomeId, WeatherMode } from './types';
import { BIOME_META } from './types';

// Musical scales in Hz
const RAGA_YAMAN = [220, 247.5, 277.2, 311.1, 330, 370, 415.3, 440]; // India warm golden
const HIRAJOSHI = [220, 247.5, 261.6, 330, 349.2, 440, 495, 523.2]; // Japan contemplative

export class FusionAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private indiaGain: GainNode | null = null;
  private japanGain: GainNode | null = null;
  private combatGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private started = false;
  private beatTimer = 0;
  private stepIdx = 0;
  private heartbeatTimer = 0;

  public start(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.started = true;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      this.indiaGain = this.ctx.createGain();
      this.indiaGain.gain.value = 0.4;
      this.indiaGain.connect(this.masterGain);

      this.japanGain = this.ctx.createGain();
      this.japanGain.gain.value = 0.05;
      this.japanGain.connect(this.masterGain);

      this.combatGain = this.ctx.createGain();
      this.combatGain.gain.value = 0.0;
      this.combatGain.connect(this.masterGain);

      // Build shared white-noise buffer for rain, wind, gunshots, foley
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Continuous tanpura-like drone
      const droneFilter = this.ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 340;
      const droneVol = this.ctx.createGain();
      droneVol.gain.value = 0.075;
      droneFilter.connect(droneVol);
      droneVol.connect(this.indiaGain);

      this.droneOsc1 = this.ctx.createOscillator();
      this.droneOsc1.type = 'sawtooth';
      this.droneOsc1.frequency.value = 110; // A2
      this.droneOsc1.connect(droneFilter);
      this.droneOsc1.start();

      this.droneOsc2 = this.ctx.createOscillator();
      this.droneOsc2.type = 'triangle';
      this.droneOsc2.frequency.value = 165; // E3
      this.droneOsc2.connect(droneFilter);
      this.droneOsc2.start();

      // Continuous rain bed
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1150;
      rainFilter.Q.value = 0.7;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Continuous wind bed
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 320;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.035;
      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();
    } catch {
      // Ignore audio failures in restricted contexts
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(
    dt: number,
    biome: BiomeId,
    weather: WeatherMode,
    combatIntensity: number,
    deadEyeActive: boolean
  ): void {
    if (!this.ctx || !this.started || this.muted) return;
    const now = this.ctx.currentTime;
    const isIndia = BIOME_META[biome].region === 'india';

    this.indiaGain?.gain.setTargetAtTime(isIndia ? 0.55 : 0.06, now, 0.8);
    this.japanGain?.gain.setTargetAtTime(isIndia ? 0.05 : 0.6, now, 0.8);
    this.combatGain?.gain.setTargetAtTime(Math.min(1, combatIntensity) * 0.75, now, 0.35);

    const targetRain = weather === 'monsoon' ? 0.22 : 0.0;
    const targetWind = weather === 'snow' ? 0.16 : weather === 'haze' ? 0.09 : weather === 'monsoon' ? 0.1 : 0.035;
    this.rainGain?.gain.setTargetAtTime(targetRain, now, 1.2);
    this.windGain?.gain.setTargetAtTime(targetWind, now, 0.9);

    if (deadEyeActive) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = 0.78;
        this.playHeartbeat();
      }
    }

    // Sequenced musical stems (sparse ambient frontier rhythm)
    const stepInterval = combatIntensity > 0.3 ? 0.46 : 0.88;
    this.beatTimer += dt;
    if (this.beatTimer >= stepInterval) {
      this.beatTimer = 0;
      this.stepIdx = (this.stepIdx + 1) % 16;

      if (isIndia) {
        // Subtle sitar-like pluck
        if (this.stepIdx % 4 === 0 || (this.stepIdx === 11 && Math.random() > 0.35)) {
          const note = RAGA_YAMAN[(this.stepIdx * 3 + Math.floor(Math.random() * 2)) % RAGA_YAMAN.length];
          this.playSitarPluck(note, this.indiaGain!);
        }
        // Bansuri airy note
        if (this.stepIdx === 2 || this.stepIdx === 10) {
          if (Math.random() > 0.45) {
            const fNote = RAGA_YAMAN[(this.stepIdx + 4) % RAGA_YAMAN.length];
            this.playFluteTone(fNote, 1.6, this.indiaGain!, 0.05);
          }
        }
        // Tabla pulse in combat or movement
        if (combatIntensity > 0.15 && (this.stepIdx % 2 === 0 || this.stepIdx % 4 === 3)) {
          this.playTabla(this.stepIdx % 4 === 0 ? 115 : 195, this.combatGain!, 0.16);
        }
      } else {
        // Shamisen pluck
        if (this.stepIdx % 4 === 0 || (this.stepIdx === 6 && Math.random() > 0.35)) {
          const note = HIRAJOSHI[(this.stepIdx * 2 + Math.floor(Math.random() * 2)) % HIRAJOSHI.length];
          this.playShamisenPluck(note, this.japanGain!);
        }
        // Shakuhachi breathy tone
        if (this.stepIdx === 4 || this.stepIdx === 12) {
          if (Math.random() > 0.4) {
            const note = HIRAJOSHI[(this.stepIdx + 2) % HIRAJOSHI.length];
            this.playFluteTone(note, 1.9, this.japanGain!, 0.055);
          }
        }
        // Taiko drum in combat
        if (combatIntensity > 0.15 && this.stepIdx % 2 === 0) {
          this.playTaiko(this.stepIdx % 4 === 0 ? 68 : 88, this.combatGain!, 0.22);
        }
      }
    }
  }

  private playSitarPluck(freq: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.012, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.32);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 3.2, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.2, now + 0.9);
    filter.Q.value = 3.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 1.4);
  }

  private playShamisenPluck(freq: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.02, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.05);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  private playFluteTone(freq: number, dur: number, dest: AudioNode, vol: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.985, now);
    osc.frequency.linearRampToValueAtTime(freq, now + 0.16);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  private playTabla(freq: number, dest: AudioNode, vol: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.5, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.12);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private playTaiko(freq: number, dest: AudioNode, vol: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.6, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + 0.38);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playHeartbeat(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.2].forEach((offset, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 64 : 52, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.14);
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(i === 0 ? 0.22 : 0.14, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    });
  }

  public playGunshot(isRifle: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isRifle ? 2800 : 2100, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + (isRifle ? 0.55 : 0.32));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isRifle ? 0.65 : 0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isRifle ? 0.6 : 0.35));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + (isRifle ? 0.65 : 0.4));

    // Low punch
    const punch = this.ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(isRifle ? 140 : 190, now);
    punch.frequency.exponentialRampToValueAtTime(36, now + 0.18);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.42, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    punch.connect(pg);
    pg.connect(this.masterGain);
    punch.start(now);
    punch.stop(now + 0.25);
  }

  public playBowRelease(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playKatanaSlash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.18);
    filter.Q.value = 1.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  public playParryRing(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [1380, 2140, 2860].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.65);
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.14 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.7);
    });
  }

  public playFootstep(surface: 'stone' | 'sand' | 'snow' | 'mud' | 'grass', isHorse: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'stone' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      surface === 'stone' ? (isHorse ? 1400 : 1000) : surface === 'snow' ? 680 : surface === 'sand' ? 520 : 400;
    const gain = this.ctx.createGain();
    const vol = isHorse ? 0.14 : 0.065;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHorse ? 0.075 : 0.055));
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.09);
  }

  public playShrineGong(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [196, 392, 588].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.22 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 2.9);
    });
  }

  public playHitMarker(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.05);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playDeadEyeEnter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.45);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public dispose(): void {
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
