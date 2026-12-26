import { apiUrl } from './apiConfig';
import { audioService } from './audioService';
import { PersonaMode, VoiceId, VoiceMixerSettings, VoiceProfile } from './types';

export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'sofia',
    name: 'Sofia',
    tagline: 'Warm, intelligent, calm & caring (Default)',
    geminiVoice: 'Zephyr',
    stylePrompt: 'Warm, intelligent, calm, reassuring personal AI companion.',
    accentLabel: 'Global Warm',
    recommendedModes: ['normal'],
    sampleLine:
      'আচ্ছা, সব সিস্টেম একদম রেডি। বলো আজ আমরা কী নিয়ে কাজ শুরু করব?',
    defaultPitch: 1.0,
    defaultSpeed: 1.0,
    defaultWarmth: 40,
  },
  {
    id: 'riya',
    name: 'Riya',
    tagline: 'Energetic, playful & cheerful (Best Friend)',
    geminiVoice: 'Kore',
    stylePrompt: 'Bright, energetic, playful best friend with upbeat warmth.',
    accentLabel: 'Upbeat Youthful',
    recommendedModes: ['best_friend'],
    sampleLine:
      'হেই! আজকের মুডটা তো বেশ দারুণ লাগছে—চলো একটা ধামাকা কিছু বানাই!',
    defaultPitch: 1.06,
    defaultSpeed: 1.07,
    defaultWarmth: 25,
  },
  {
    id: 'ananya',
    name: 'Ananya',
    tagline: 'Soft, slow-paced & soothing (Night / Comfort)',
    geminiVoice: 'Leda',
    stylePrompt: 'Soft, unhurried, gentle, deeply soothing late-night voice.',
    accentLabel: 'Soft Whisper',
    recommendedModes: ['wife'],
    sampleLine:
      'অনেক রাত হয়ে গেছে, একটু শান্ত হয়ে বসো… আজকের ক্লান্তিটা এবার ছেড়ে দাও।',
    defaultPitch: 0.96,
    defaultSpeed: 0.91,
    defaultWarmth: 68,
  },
  {
    id: 'maya',
    name: 'Maya',
    tagline: 'Deep, confident & sharp (Coding / Creator)',
    geminiVoice: 'Aoede',
    stylePrompt: 'Crisp, confident, articulate, studio-grade technical director.',
    accentLabel: 'Studio Crisp',
    recommendedModes: ['normal'],
    sampleLine:
      'Architecture looks clean. Let us isolate the bottleneck and ship the release.',
    defaultPitch: 0.94,
    defaultSpeed: 1.03,
    defaultWarmth: 20,
  },
  {
    id: 'ishani',
    name: 'Ishani',
    tagline: 'Expressive, affectionate & teasing (GF / Wife)',
    geminiVoice: 'Kore',
    stylePrompt: 'Expressive, affectionate, subtly teasing romantic partner tone.',
    accentLabel: 'Expressive Intimate',
    recommendedModes: ['gf', 'wife'],
    sampleLine:
      'হুম… আবার আমার কথা না শুনে রাত জাগছো? আচ্ছা বলো, কী খাবে এখন?',
    defaultPitch: 1.02,
    defaultSpeed: 0.97,
    defaultWarmth: 55,
  },
  {
    id: 'zoya',
    name: 'Zoya',
    tagline: 'Modern Indo-Western (Bengali · Hindi · English)',
    geminiVoice: 'Zephyr',
    stylePrompt: 'Modern cosmopolitan Indo-Western voice blending Bengali, Hindi, and English seamlessly.',
    accentLabel: 'Indo-Western',
    recommendedModes: ['best_friend', 'gf'],
    sampleLine:
      'Listen, আজকে vibe-টা একটু অন্যরকম—चलो कुछ crazy cinematic try करते हैं!',
    defaultPitch: 1.01,
    defaultSpeed: 1.02,
    defaultWarmth: 35,
  },
];

export function getVoiceProfile(id: VoiceId): VoiceProfile {
  return VOICE_PROFILES.find((v) => v.id === id) || VOICE_PROFILES[0];
}

export function getAutoVoiceForMode(mode: PersonaMode, whisperMode: boolean): VoiceId {
  if (whisperMode) return 'ananya';
  switch (mode) {
    case 'best_friend':
      return 'riya';
    case 'gf':
      return 'ishani';
    case 'wife':
      return 'ananya';
    default:
      return 'sofia';
  }
}

export const voiceRouterService = {
  async speak(
    text: string,
    voiceId: VoiceId,
    mixer: VoiceMixerSettings,
    options?: { whisperMode?: boolean; onFallbackUsed?: (reason: string) => void }
  ): Promise<{ engineUsed: string }> {
    const profile = getVoiceProfile(voiceId);
    const whisper = Boolean(options?.whisperMode);

    // Offline Neural Fallback when offline or explicitly selected
    if (mixer.ttsEngine === 'offline_neural' || !navigator.onLine) {
      await this.speakOfflineNeural(text, mixer, whisper);
      return { engineUsed: 'Offline Local Neural TTS' };
    }

    try {
      const expressive = voiceId === 'ishani' || voiceId === 'riya' || whisper;
      const res = await fetch(apiUrl('/api/voice/tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice: profile.geminiVoice,
          style: whisper
            ? `Soft gentle whisper tone. ${profile.stylePrompt}`
            : profile.stylePrompt,
          expressive,
          language: 'en-US',
        }),
      });

      if (!res.ok) {
        throw new Error(`TTS HTTP ${res.status}`);
      }
      const data = (await res.json()) as { audioBase64?: string; model?: string };
      if (!data.audioBase64) {
        throw new Error('Empty audio payload');
      }

      await audioService.playWavBase64(data.audioBase64, mixer, whisper);
      return { engineUsed: data.model || 'Gemini 3.8 TTS' };
    } catch (err) {
      options?.onFallbackUsed?.(err instanceof Error ? err.message : 'Cloud TTS fallback');
      await this.speakOfflineNeural(text, mixer, whisper);
      return { engineUsed: 'Local Neural Fallback' };
    }
  },

  speakOfflineNeural(
    text: string,
    mixer: VoiceMixerSettings,
    whisper = false
  ): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /female|zira|samantha|google.*en|bengali|hindi/i.test(v.name)) ||
        voices[0];
      if (preferred) utter.voice = preferred;
      utter.pitch = Math.max(0.5, Math.min(2.0, mixer.pitch));
      utter.rate = Math.max(0.5, Math.min(2.0, mixer.speed));
      utter.volume = whisper ? 0.35 : 0.95;
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      window.speechSynthesis.speak(utter);
    });
  },
};
