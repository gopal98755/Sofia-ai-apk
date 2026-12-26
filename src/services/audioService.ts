import { VoiceMixerSettings } from './types';

function float32ToBase64Pcm16(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export const AMBIENT_TRACKS = [
  { name: 'Midnight Lo-Fi Rain', freq1: 110, freq2: 164.81, noiseMix: 0.08 },
  { name: 'Arc Focus Theta Pad', freq1: 146.83, freq2: 220, noiseMix: 0.02 },
  { name: 'Stealth Night Calm', freq1: 98, freq2: 146.83, noiseMix: 0.04 },
];

class SofiaAudioService {
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private nextStartTime = 0;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private currentWavAudio: AudioBufferSourceNode | null = null;
  private isPlayingOutput = false;
  private whisperGain = 1.0;
  private masterVolume = 0.9;

  // Ambient Media Synth state
  private ambientCtx: AudioContext | null = null;
  private ambientGain: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private ambientPlaying = false;

  setWhisperMode(enabled: boolean): void {
    this.whisperGain = enabled ? 0.38 : 1.0;
  }

  setMasterVolume(percent: number): void {
    this.masterVolume = Math.max(0, Math.min(1, percent / 100));
    if (this.ambientGain && this.ambientCtx) {
      this.ambientGain.gain.setTargetAtTime(
        0.16 * this.masterVolume,
        this.ambientCtx.currentTime,
        0.08
      );
    }
  }

  getIsPlaying(): boolean {
    return this.isPlayingOutput || this.activeSources.size > 0;
  }

  private vadHangoverMs = 1100;
  private lastSpeechDetectedAt = 0;

  setVadHangoverMs(ms: number): void {
    this.vadHangoverMs = Math.max(400, Math.min(2500, ms));
  }

  playWakeChime(): void {
    try {
      const ctx = this.ensureOutputContext();
      const now = ctx.currentTime;
      [587.33, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.14 * this.masterVolume, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.28);
      });
    } catch {
      // ignore
    }
  }

  async startMicCapture(callbacks: {
    onPcmChunk: (base64Pcm16: string) => void;
    onVadLevel: (rms: number, isSpeech: boolean, isWhisper: boolean, turnHeld: boolean) => void;
  }): Promise<void> {
    this.stopMicCapture();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.inputCtx = new AudioCtx({ sampleRate: 16000 });
    if (this.inputCtx.state === 'suspended') {
      await this.inputCtx.resume();
    }

    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const source = this.inputCtx.createMediaStreamSource(this.micStream);
    this.inputAnalyser = this.inputCtx.createAnalyser();
    this.inputAnalyser.fftSize = 128;

    this.processor = this.inputCtx.createScriptProcessor(4096, 1, 1);
    source.connect(this.inputAnalyser);
    this.inputAnalyser.connect(this.processor);
    this.processor.connect(this.inputCtx.destination);

    this.processor.onaudioprocess = (ev) => {
      const channel = ev.inputBuffer.getChannelData(0);
      let sumSq = 0;
      let zeroCrossings = 0;
      for (let i = 0; i < channel.length; i++) {
        sumSq += channel[i] * channel[i];
        if (i > 0 && ((channel[i] >= 0 && channel[i - 1] < 0) || (channel[i] < 0 && channel[i - 1] >= 0))) {
          zeroCrossings++;
        }
      }
      const rms = Math.sqrt(sumSq / channel.length);
      const zcr = zeroCrossings / channel.length;
      // Speech typically combines energy above noise floor with voiced zero-crossing profile
      const isSpeech = rms > 0.022 && zcr < 0.45;
      const isWhisper = rms > 0.008 && rms <= 0.028;

      if (isSpeech) {
        this.lastSpeechDetectedAt = Date.now();
      }
      const turnHeld = isSpeech || Date.now() - this.lastSpeechDetectedAt < this.vadHangoverMs;

      callbacks.onVadLevel(rms, isSpeech, isWhisper, turnHeld);
      callbacks.onPcmChunk(float32ToBase64Pcm16(channel));
    };
  }

  stopMicCapture(): void {
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.inputCtx) {
      this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    this.inputAnalyser = null;
  }

  private ensureOutputContext(): AudioContext {
    if (!this.outputCtx || this.outputCtx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.outputCtx = new AudioCtx({ sampleRate: 24000 });
      this.outputAnalyser = this.outputCtx.createAnalyser();
      this.outputAnalyser.fftSize = 128;
      this.outputAnalyser.connect(this.outputCtx.destination);
      this.nextStartTime = this.outputCtx.currentTime;
    }
    if (this.outputCtx.state === 'suspended') {
      this.outputCtx.resume().catch(() => {});
    }
    return this.outputCtx;
  }

  enqueuePcm24k(base64Pcm: string, mixer?: Partial<VoiceMixerSettings>): void {
    const ctx = this.ensureOutputContext();
    const float32 = base64Pcm16ToFloat32(base64Pcm);
    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    if (mixer?.speed) {
      source.playbackRate.value = Math.max(0.75, Math.min(1.35, mixer.speed));
    }

    const gainNode = ctx.createGain();
    gainNode.gain.value = this.whisperGain * this.masterVolume;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const warmth = mixer?.warmth ?? 35;
    filter.frequency.value = 12000 - warmth * 65;

    source.connect(filter);
    filter.connect(gainNode);
    if (this.outputAnalyser) {
      gainNode.connect(this.outputAnalyser);
    } else {
      gainNode.connect(ctx.destination);
    }

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.01, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration / (source.playbackRate.value || 1);

    this.isPlayingOutput = true;
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.isPlayingOutput = false;
      }
    };
    source.start(startAt);
  }

  async playWavBase64(
    wavBase64: string,
    mixer: VoiceMixerSettings,
    whisperMode = false
  ): Promise<void> {
    this.stopOutputPlayback();
    const ctx = this.ensureOutputContext();

    const binary = atob(wavBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
    const source = ctx.createBufferSource();
    source.buffer = decoded;

    source.playbackRate.value = Math.max(0.75, Math.min(1.35, mixer.speed));
    const pitchSemitones = (mixer.pitch - 1.0) * 12;
    source.detune.value = pitchSemitones * 100;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = whisperMode ? 3200 : 12000 - mixer.warmth * 65;

    const gainNode = ctx.createGain();
    gainNode.gain.value = (whisperMode ? 0.42 : 0.95) * this.masterVolume;

    source.connect(filter);
    filter.connect(gainNode);
    if (this.outputAnalyser) {
      gainNode.connect(this.outputAnalyser);
    } else {
      gainNode.connect(ctx.destination);
    }

    this.currentWavAudio = source;
    this.isPlayingOutput = true;

    return new Promise((resolve) => {
      source.onended = () => {
        if (this.currentWavAudio === source) {
          this.currentWavAudio = null;
        }
        this.isPlayingOutput = false;
        resolve();
      };
      source.start(0);
    });
  }

  stopOutputPlayback(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    if (this.currentWavAudio) {
      try {
        this.currentWavAudio.stop();
      } catch {
        // ignore
      }
      this.currentWavAudio = null;
    }
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    }
    this.isPlayingOutput = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  // Real Ambient Soundscape Media Player (for OS controlMedia & Night Mode)
  startAmbientMedia(trackIndex = 0): void {
    this.stopAmbientMedia();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const track = AMBIENT_TRACKS[trackIndex % AMBIENT_TRACKS.length];
    const master = ctx.createGain();
    master.gain.value = 0.16 * this.masterVolume;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    filter.connect(master);
    master.connect(ctx.destination);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = track.freq1;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = track.freq2;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.35;

    // Gentle pink-like rain buffer
    const noiseLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 1.8;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = track.noiseMix * 3;

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    noiseSrc.connect(noiseGain);
    noiseGain.connect(filter);

    osc1.start();
    osc2.start();
    noiseSrc.start();

    this.ambientCtx = ctx;
    this.ambientGain = master;
    this.ambientNodes = [osc1, osc2, noiseSrc];
    this.ambientPlaying = true;
  }

  stopAmbientMedia(): void {
    for (const node of this.ambientNodes) {
      try {
        (node as OscillatorNode).stop?.();
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.ambientNodes = [];
    if (this.ambientCtx) {
      this.ambientCtx.close().catch(() => {});
      this.ambientCtx = null;
    }
    this.ambientGain = null;
    this.ambientPlaying = false;
  }

  isAmbientPlaying(): boolean {
    return this.ambientPlaying;
  }

  playAlarmChime(): void {
    try {
      const ctx = this.ensureOutputContext();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.18 * this.masterVolume, now + idx * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.48);
      });
    } catch {
      // ignore
    }
  }

  getOrbEnergy(): { inputLevel: number; outputLevel: number; spectrum: number[] } {
    const spectrum = new Array(24).fill(0);
    let inputLevel = 0;
    let outputLevel = 0;

    if (this.inputAnalyser) {
      const data = new Uint8Array(this.inputAnalyser.frequencyBinCount);
      this.inputAnalyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      inputLevel = sum / (data.length * 255);
      for (let i = 0; i < 24; i++) {
        spectrum[i] = Math.max(spectrum[i], (data[i % data.length] || 0) / 255);
      }
    }

    if (this.outputAnalyser && this.isPlayingOutput) {
      const data = new Uint8Array(this.outputAnalyser.frequencyBinCount);
      this.outputAnalyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      outputLevel = sum / (data.length * 255);
      for (let i = 0; i < 24; i++) {
        spectrum[i] = Math.max(spectrum[i], (data[i % data.length] || 0) / 255);
      }
    }

    return { inputLevel, outputLevel, spectrum };
  }

  async captureVoiceSignature(durationMs = 2200): Promise<string> {
    const samples: number[] = [];
    await this.startMicCapture({
      onPcmChunk: () => {},
      onVadLevel: (rms) => {
        samples.push(Math.round(rms * 1000));
      },
    });
    await new Promise((r) => setTimeout(r, durationMs));
    this.stopMicCapture();
    const avg = samples.length
      ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length)
      : 42;
    const peak = samples.length ? Math.max(...samples) : 120;
    return `VP-${avg.toString(16).toUpperCase()}-${peak.toString(16).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }
}

export const audioService = new SofiaAudioService();
