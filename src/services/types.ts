export type PersonaMode = 'normal' | 'best_friend' | 'gf' | 'wife';

export type ThemeReactorKey = 'arc_blue' | 'quantum_violet' | 'nova_amber' | 'stealth_dim';

export type VoiceId = 'sofia' | 'riya' | 'ananya' | 'maya' | 'ishani' | 'zoya';

export type TtsEngine = 'gemini_live' | 'regional_accent' | 'offline_neural';

export type UserMood = 'calm' | 'happy' | 'tired' | 'stressed' | 'angry' | 'playful';

export interface VoiceProfile {
  id: VoiceId;
  name: string;
  tagline: string;
  geminiVoice: string;
  stylePrompt: string;
  accentLabel: string;
  recommendedModes: PersonaMode[];
  sampleLine: string;
  defaultPitch: number;
  defaultSpeed: number;
  defaultWarmth: number;
}

export interface VoiceMixerSettings {
  pitch: number; // 0.75 to 1.25
  speed: number; // 0.75 to 1.35
  warmth: number; // 0 to 100 (breathiness / low-pass warmth)
  autoSwitchByMode: boolean;
  ttsEngine: TtsEngine;
}

export interface VoicePreset {
  id: string;
  name: string;
  voiceId: VoiceId;
  pitch: number;
  speed: number;
  warmth: number;
  createdAt: number;
}

export interface LifeNote {
  id: string;
  title: string;
  content: string;
  category: 'idea' | 'song' | 'personal' | 'code' | 'journal' | 'briefing';
  tags: string[];
  linkedNoteIds: string[];
  locked: boolean;
  mood?: UserMood;
  createdAt: number;
  updatedAt: number;
}

export interface ClipboardItem {
  id: string;
  content: string;
  kind: 'link' | 'code' | 'text';
  sourceLabel: string;
  pinned: boolean;
  createdAt: number;
}

export interface MoodEntry {
  id: string;
  mood: UserMood;
  energy: number; // 1-10
  note: string;
  timestamp: number;
}

export interface EventReminder {
  id: string;
  title: string;
  dateIso: string;
  category: 'birthday' | 'deadline' | 'anniversary' | 'personal';
  autoDraftWish: string;
  completed: boolean;
}

export interface VoiceRoutine {
  id: string;
  name: string;
  triggerPhrase: string;
  description: string;
  active: boolean;
  steps: string[];
  themeOverride?: ThemeReactorKey;
}

export interface DeviceDiagnostics {
  ramUsedPercent: number;
  ramLabel: string;
  cpuCores: number;
  cpuLoadPercent: number;
  batteryLevel: number;
  batteryCharging: boolean;
  batteryTempC: number;
  networkPingMs: number;
  networkType: string;
  online: boolean;
}

export interface ToolActionPayload {
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  modelUsed?: string;
  routingReason?: string;
  detectedMood?: UserMood;
  sources?: Array<{ url: string; title?: string }>;
  actions?: ToolActionPayload[];
  whisper?: boolean;
}

export interface GeneratedPromptResult {
  englishSceneSummary: string;
  imagePrompt: string;
  videoPrompt: string;
  cinematicCameraNotes: string;
}

export interface StudioScriptResult {
  title: string;
  formattedScript: string;
  captions: string[];
  hashtags: string[];
}

export interface SecurityConfig {
  voicePrintEnrolled: boolean;
  voicePrintSignature: string;
  vaultLocked: boolean;
  pinCode: string;
  ownerName: string;
}

export interface OsControlState {
  brightness: number; // 40 to 100
  volume: number; // 0 to 100
  eyeComfort: boolean;
  dnd: boolean;
  flashlight: boolean;
  brightnessLocked: boolean;
  mediaPlaying: boolean;
  mediaTrackIndex: number;
  mediaTrackName: string;
}

export interface AlarmItem {
  id: string;
  label: string;
  triggerAt: number;
  ringing: boolean;
}

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface UserMemoryProfile {
  userName: string;
  preferredLanguage: string;
  facts: string[];
  updatedAt: number;
}

export interface SmartHomeDevice {
  id: string;
  name: string;
  room: string;
  kind: 'light' | 'ac' | 'plug' | 'strip';
  on: boolean;
  valueLabel: string;
}

export interface ProactiveAlert {
  id: string;
  title: string;
  message: string;
  kind: 'weather' | 'reminder' | 'wellness' | 'system';
  createdAt: number;
}


