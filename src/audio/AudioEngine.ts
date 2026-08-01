// AudioEngine wraps the Web Audio API. It exposes a single frame of extracted
// features per read() call so the paint engine stays decoupled from audio plumbing.

export interface AudioFeatures {
  // Overall loudness, 0..1 (smoothed).
  volume: number;
  // Instantaneous loudness before smoothing, 0..1 (good for spark triggers).
  rawVolume: number;
  // Energy in low / mid / high frequency bands, each 0..1.
  bass: number;
  mid: number;
  treble: number;
  // Dominant frequency in Hz (0 when silent).
  dominantHz: number;
  // Dominant pitch mapped to a hue, 0..360.
  hue: number;
  // A crude onset/beat flag: true on a sudden energy jump.
  beat: boolean;
  // Raw frequency spectrum bytes (0..255), reused each frame.
  spectrum: Uint8Array;
}

export type AudioSource = "mic" | "file";

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freq = new Uint8Array(new ArrayBuffer(0));
  private time = new Uint8Array(new ArrayBuffer(0));

  private micStream: MediaStream | null = null;
  private mediaEl: HTMLAudioElement | null = null;
  private sourceNode: AudioNode | null = null;

  private smoothedVolume = 0;
  private prevEnergy = 0;
  private beatCooldown = 0;

  source: AudioSource | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new Ctor();
    }
    return this.ctx;
  }

  private buildAnalyser(): AnalyserNode {
    const ctx = this.ensureContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.8;
    this.freq = new Uint8Array(analyser.frequencyBinCount);
    this.time = new Uint8Array(analyser.frequencyBinCount);
    this.analyser = analyser;
    return analyser;
  }

  async startMic(): Promise<void> {
    await this.stop();
    const ctx = this.ensureContext();
    await ctx.resume();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.micStream = stream;
    const analyser = this.buildAnalyser();
    const src = ctx.createMediaStreamSource(stream);
    src.connect(analyser);
    this.sourceNode = src;
    this.source = "mic";
  }

  // Play an uploaded/selected file and route it to both the analyser and speakers.
  async startFile(file: File): Promise<HTMLAudioElement> {
    await this.stop();
    const ctx = this.ensureContext();
    await ctx.resume();

    const url = URL.createObjectURL(file);
    const el = new Audio(url);
    el.crossOrigin = "anonymous";
    el.loop = false;
    this.mediaEl = el;

    const analyser = this.buildAnalyser();
    const src = ctx.createMediaElementSource(el);
    src.connect(analyser);
    analyser.connect(ctx.destination);
    this.sourceNode = src;
    this.source = "file";

    await el.play();
    return el;
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 44100;
  }

  read(): AudioFeatures | null {
    const analyser = this.analyser;
    if (!analyser) return null;

    analyser.getByteFrequencyData(this.freq);
    analyser.getByteTimeDomainData(this.time);

    const bins = this.freq.length;
    const sr = this.sampleRate;
    const nyquist = sr / 2;

    // Band edges in Hz.
    const bassMax = 250;
    const midMax = 2000;
    const idxOf = (hz: number) =>
      Math.min(bins - 1, Math.max(0, Math.round((hz / nyquist) * bins)));

    const bassEnd = idxOf(bassMax);
    const midEnd = idxOf(midMax);

    let bassSum = 0;
    let midSum = 0;
    let trebleSum = 0;
    let peak = 0;
    let peakIdx = 0;

    for (let i = 0; i < bins; i++) {
      const v = this.freq[i];
      if (i <= bassEnd) bassSum += v;
      else if (i <= midEnd) midSum += v;
      else trebleSum += v;
      if (v > peak) {
        peak = v;
        peakIdx = i;
      }
    }

    const bass = bassSum / (bassEnd + 1) / 255;
    const mid = midSum / Math.max(1, midEnd - bassEnd) / 255;
    const treble = trebleSum / Math.max(1, bins - midEnd) / 255;

    // RMS loudness from the time-domain waveform (0..1).
    let sumSq = 0;
    for (let i = 0; i < this.time.length; i++) {
      const c = (this.time[i] - 128) / 128;
      sumSq += c * c;
    }
    const rawVolume = Math.min(1, Math.sqrt(sumSq / this.time.length) * 1.6);
    this.smoothedVolume = this.smoothedVolume * 0.82 + rawVolume * 0.18;

    const dominantHz = peak > 20 ? (peakIdx / bins) * nyquist : 0;
    const hue = dominantHz > 0 ? hzToHue(dominantHz) : (this.smoothedVolume * 360) % 360;

    // Simple beat detection: spike in total energy relative to a decaying average.
    const energy = bass * 0.7 + mid * 0.2 + treble * 0.1;
    let beat = false;
    if (this.beatCooldown > 0) this.beatCooldown--;
    if (energy > this.prevEnergy * 1.35 && energy > 0.15 && this.beatCooldown === 0) {
      beat = true;
      this.beatCooldown = 6;
    }
    this.prevEnergy = this.prevEnergy * 0.9 + energy * 0.1;

    return {
      volume: this.smoothedVolume,
      rawVolume,
      bass,
      mid,
      treble,
      dominantHz,
      hue,
      beat,
      spectrum: this.freq,
    };
  }

  async stop(): Promise<void> {
    if (this.mediaEl) {
      this.mediaEl.pause();
      if (this.mediaEl.src) URL.revokeObjectURL(this.mediaEl.src);
      this.mediaEl = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        /* already disconnected */
      }
      this.sourceNode = null;
    }
    this.analyser = null;
    this.source = null;
    this.smoothedVolume = 0;
    this.prevEnergy = 0;
  }
}

// Map a frequency (Hz) to a hue by wrapping octaves onto the color wheel, so
// pitch class -> color the way a synesthete might experience it.
function hzToHue(hz: number): number {
  const a4 = 440;
  const semitones = 12 * Math.log2(hz / a4);
  const pitchClass = ((Math.round(semitones) % 12) + 12) % 12;
  return (pitchClass / 12) * 360;
}
