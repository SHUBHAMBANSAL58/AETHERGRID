let sharedAudioCtx: AudioContext | null = null;

export type UiSoundKind = 'click' | 'switch' | 'confirm' | 'alert';

export interface SpatialAudioOptions {
  /** Stereo pan from -1 (left) to +1 (right). Defaults to 0 (center). */
  pan?: number;
  /** Optional viewport pointer X used to derive spatial stereo pan. */
  clientX?: number;
}

export function clampPan(pan: number): number {
  if (!Number.isFinite(pan)) return 0;
  return Math.max(-0.85, Math.min(0.85, pan));
}

export function computeStereoPanFromX(clientX: number, viewportWidth: number): number {
  if (!Number.isFinite(clientX) || !Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return 0;
  }
  const normalized = (clientX / viewportWidth) * 2 - 1;
  return clampPan(normalized * 0.75);
}

function resolvePan(options?: SpatialAudioOptions): number {
  if (!options) return 0;
  if (typeof options.pan === 'number') return clampPan(options.pan);
  if (typeof options.clientX === 'number' && typeof window !== 'undefined') {
    return computeStereoPanFromX(options.clientX, window.innerWidth);
  }
  return 0;
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Optional, strictly opt-in Web Audio spatial UI feedback synthesizer.
 * Uses StereoPannerNode and soft low-pass harmonic envelopes; remains completely silent
 * unless `enabled === true`.
 */
export function playUiTone(
  kind: UiSoundKind,
  enabled = false,
  options?: SpatialAudioOptions
): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const panValue = resolvePan(options);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(kind === 'alert' ? 2400 : 1850, now);
    filter.Q.setValueAtTime(0.7, now);

    const masterGain = ctx.createGain();
    let outputNode: AudioNode = masterGain;

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(panValue, now);
      masterGain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      outputNode.connect(ctx.destination);
    }

    filter.connect(masterGain);

    if (kind === 'click') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(460, now + 0.042);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.018, now + 0.006);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.052);
    } else if (kind === 'switch') {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const overtoneGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.058);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(1040, now);
      overtoneGain.gain.setValueAtTime(0.25, now);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.022, now + 0.01);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      osc.connect(filter);
      overtone.connect(overtoneGain);
      overtoneGain.connect(filter);
      osc.start(now);
      overtone.start(now);
      osc.stop(now + 0.08);
      overtone.stop(now + 0.08);
    } else if (kind === 'confirm') {
      const osc = ctx.createOscillator();
      const fifth = ctx.createOscillator();
      const fifthGain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.setValueAtTime(640, now + 0.055);

      fifth.type = 'sine';
      fifth.frequency.setValueAtTime(720, now);
      fifth.frequency.setValueAtTime(960, now + 0.055);
      fifthGain.gain.setValueAtTime(0.32, now);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.026, now + 0.012);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.145);

      osc.connect(filter);
      fifth.connect(fifthGain);
      fifthGain.connect(filter);
      osc.start(now);
      fifth.start(now);
      osc.stop(now + 0.15);
      fifth.stop(now + 0.15);
    } else {
      // Subtle two-step spatial observatory alert chime
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(440, now + 0.09);
      osc.frequency.setValueAtTime(587.33, now + 0.17);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.03, now + 0.014);
      masterGain.gain.exponentialRampToValueAtTime(0.008, now + 0.15);
      masterGain.gain.linearRampToValueAtTime(0.028, now + 0.18);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.31);
    }
  } catch {
    // Ignore audio permission or hardware failures cleanly
  }
}

export function playSpatialFromEvent(
  kind: UiSoundKind,
  enabled: boolean,
  e?: { clientX?: number } | null
): void {
  if (!enabled) return;
  playUiTone(kind, enabled, typeof e?.clientX === 'number' ? { clientX: e.clientX } : undefined);
}

export interface AmbientSoundParams {
  windCutoffHz: number;
  windGain: number;
  rainGain: number;
  padFreqHz: number;
  padGain: number;
  profileLabel: string;
}

export function computeAmbientSoundParams(bundle?: {
  current?: {
    windSpeedKmh?: number | null;
    precipitationMm?: number | null;
    temperatureC?: number | null;
  };
  airQuality?: {
    usAqi?: number | null;
  };
} | null): AmbientSoundParams {
  const wind = Math.max(0, Math.min(80, bundle?.current?.windSpeedKmh ?? 10));
  const rain = Math.max(0, Math.min(25, bundle?.current?.precipitationMm ?? 0));
  const aqi = Math.max(0, Math.min(350, bundle?.airQuality?.usAqi ?? 45));

  const windNorm = wind / 55;
  const rainNorm = Math.min(1, rain / 6);
  const aqiNorm = Math.min(1, aqi / 220);

  const windCutoffHz = Math.round(220 + windNorm * 680);
  const windGain = Number((0.008 + windNorm * 0.022).toFixed(4));
  const rainGain = Number((rain > 0.05 ? 0.006 + rainNorm * 0.02 : 0).toFixed(4));
  const padFreqHz = Number((110 - aqiNorm * 22 + windNorm * 14).toFixed(1));
  const padGain = Number((0.006 + (1 - rainNorm * 0.35) * 0.006).toFixed(4));

  const profileLabel =
    rain > 0.5
      ? 'Precipitation Wash & Wind'
      : wind >= 24
        ? 'High-Velocity Jet Breeze'
        : aqi >= 120
          ? 'Dense Particulate Low Drone'
          : 'Calm Atmospheric Bed';

  return { windCutoffHz, windGain, rainGain, padFreqHz, padGain, profileLabel };
}

class AmbientSoundscapeEngine {
  private running = false;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGainNode: GainNode | null = null;
  private rainGainNode: GainNode | null = null;
  private padOsc: OscillatorNode | null = null;
  private padGainNode: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;

  public isRunning(): boolean {
    return this.running;
  }

  public start(bundle?: Parameters<typeof computeAmbientSoundParams>[0]): boolean {
    if (typeof window === 'undefined') return false;
    if (this.running) {
      this.update(bundle);
      return true;
    }
    try {
      const ctx = getOrCreateAudioContext();
      if (!ctx) return false;

      const params = computeAmbientSoundParams(bundle);
      const now = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(0.85, now + 0.6);
      master.connect(ctx.destination);

      // Procedural 2s brown/pink noise buffer for natural aerodynamic wind + rain texture
      const bufferSize = Math.floor(ctx.sampleRate * 2);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = output[i];
        output[i] *= 2.4;
      }

      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(params.windCutoffHz, now);
      windFilter.Q.setValueAtTime(1.1, now);

      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(params.windGain, now);
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start(now);

      const rainSource = ctx.createBufferSource();
      rainSource.buffer = noiseBuffer;
      rainSource.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.setValueAtTime(1800, now);

      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(params.rainGain, now);
      rainSource.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSource.start(now);

      const padOsc = ctx.createOscillator();
      padOsc.type = 'sine';
      padOsc.frequency.setValueAtTime(params.padFreqHz, now);
      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(params.padGain, now);
      padOsc.connect(padGain);
      padGain.connect(master);
      padOsc.start(now);

      this.masterGain = master;
      this.windFilter = windFilter;
      this.windGainNode = windGain;
      this.rainGainNode = rainGain;
      this.padOsc = padOsc;
      this.padGainNode = padGain;
      this.noiseSource = windSource;
      this.rainSource = rainSource;
      this.running = true;
      return true;
    } catch {
      return false;
    }
  }

  public update(bundle?: Parameters<typeof computeAmbientSoundParams>[0]): void {
    if (!this.running || !sharedAudioCtx) return;
    try {
      const now = sharedAudioCtx.currentTime;
      const params = computeAmbientSoundParams(bundle);
      this.windFilter?.frequency.setTargetAtTime(params.windCutoffHz, now, 0.35);
      this.windGainNode?.gain.setTargetAtTime(params.windGain, now, 0.35);
      this.rainGainNode?.gain.setTargetAtTime(params.rainGain, now, 0.35);
      this.padOsc?.frequency.setTargetAtTime(params.padFreqHz, now, 0.45);
      this.padGainNode?.gain.setTargetAtTime(params.padGain, now, 0.35);
    } catch {
      // ignore update error
    }
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    try {
      const ctx = sharedAudioCtx;
      if (ctx && this.masterGain) {
        const now = ctx.currentTime;
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
      }
      const noise = this.noiseSource;
      const rain = this.rainSource;
      const osc = this.padOsc;
      const master = this.masterGain;
      window.setTimeout(() => {
        try {
          noise?.stop();
          rain?.stop();
          osc?.stop();
          master?.disconnect();
        } catch {
          // ignore
        }
      }, 240);
    } catch {
      // ignore
    }
    this.masterGain = null;
    this.windFilter = null;
    this.windGainNode = null;
    this.rainGainNode = null;
    this.padOsc = null;
    this.padGainNode = null;
    this.noiseSource = null;
    this.rainSource = null;
  }
}

export const ambientSoundscape = new AmbientSoundscapeEngine();

