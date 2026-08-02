// AudioEngine wraps the Web Audio API. A single AnalyserNode is fed either by a
// persistent <audio> element (playlist / uploads) or by the microphone. The
// analyser is a dead-end (never connected to the destination) so the mic can
// never cause feedback; the element is routed to the speakers separately.

export interface AudioFeatures {
  volume: number;
  rawVolume: number;
  bass: number;
  mid: number;
  treble: number;
  dominantHz: number;
  hue: number;
  beat: boolean;
  // Full frequency spectrum, 0..255 per bin (bass -> treble, left -> right).
  spectrum: Uint8Array;
  // Time-domain waveform, 0..255 centered at 128.
  waveform: Uint8Array;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freq = new Uint8Array(new ArrayBuffer(0));
  private time = new Uint8Array(new ArrayBuffer(0));

  private elSource: MediaElementAudioSourceNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;

  private smoothedVolume = 0;
  private prevEnergy = 0;
  private beatCooldown = 0;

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

  private ensureAnalyser(): AnalyserNode {
    const ctx = this.ensureContext();
    if (!this.analyser) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.82;
      this.freq = new Uint8Array(analyser.frequencyBinCount);
      this.time = new Uint8Array(analyser.frequencyBinCount);
      this.analyser = analyser;
    }
    return this.analyser;
  }

  async resume(): Promise<void> {
    await this.ensureContext().resume();
  }

  // Attach a persistent <audio> element. Safe to call once per element.
  connectElement(el: HTMLMediaElement): void {
    const ctx = this.ensureContext();
    const analyser = this.ensureAnalyser();
    if (!this.elSource) {
      this.elSource = ctx.createMediaElementSource(el);
      this.elSource.connect(analyser);
      this.elSource.connect(ctx.destination);
    }
  }

  async startMic(): Promise<void> {
    const ctx = this.ensureContext();
    await ctx.resume();
    const analyser = this.ensureAnalyser();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.micStream = stream;
    this.micSource = ctx.createMediaStreamSource(stream);
    this.micSource.connect(analyser);
  }

  stopMic(): void {
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        /* noop */
      }
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 44100;
  }

  get ready(): boolean {
    return !!this.analyser;
  }

  read(): AudioFeatures | null {
    const analyser = this.analyser;
    if (!analyser) return null;

    analyser.getByteFrequencyData(this.freq);
    analyser.getByteTimeDomainData(this.time);

    const bins = this.freq.length;
    const nyquist = this.sampleRate / 2;
    const idxOf = (hz: number) =>
      Math.min(bins - 1, Math.max(0, Math.round((hz / nyquist) * bins)));

    const bassEnd = idxOf(250);
    const midEnd = idxOf(2000);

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

    let sumSq = 0;
    for (let i = 0; i < this.time.length; i++) {
      const c = (this.time[i] - 128) / 128;
      sumSq += c * c;
    }
    const rawVolume = Math.min(1, Math.sqrt(sumSq / this.time.length) * 1.7);
    this.smoothedVolume = this.smoothedVolume * 0.82 + rawVolume * 0.18;

    const dominantHz = peak > 20 ? (peakIdx / bins) * nyquist : 0;
    const hue = dominantHz > 0 ? hzToHue(dominantHz) : 0;

    const energy = bass * 0.7 + mid * 0.2 + treble * 0.1;
    let beat = false;
    if (this.beatCooldown > 0) this.beatCooldown--;
    if (energy > this.prevEnergy * 1.32 && energy > 0.14 && this.beatCooldown === 0) {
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
      waveform: this.time,
    };
  }
}

// Map a frequency to a hue by pitch class, so pitch -> color like synesthesia.
function hzToHue(hz: number): number {
  const semitones = 12 * Math.log2(hz / 440);
  const pitchClass = ((Math.round(semitones) % 12) + 12) % 12;
  return (pitchClass / 12) * 360;
}
