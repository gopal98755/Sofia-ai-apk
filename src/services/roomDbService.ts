import {
  ClipboardItem,
  EventReminder,
  LifeNote,
  MoodEntry,
  SecurityConfig,
  SmartHomeDevice,
  UserMemoryProfile,
  UserMood,
  VoiceMixerSettings,
  VoicePreset,
  VoiceRoutine,
} from './types';

const KEYS = {
  NOTES: 'sofia_room_notes_v1',
  CLIPBOARD: 'sofia_room_clipboard_v1',
  MOODS: 'sofia_room_moods_v1',
  EVENTS: 'sofia_room_events_v1',
  ROUTINES: 'sofia_room_routines_v1',
  MIXER: 'sofia_voice_mixer_v1',
  PRESETS: 'sofia_voice_presets_v1',
  SECURITY: 'sofia_security_v1',
  MEMORY: 'sofia_user_memory_v1',
  SMARTHOME: 'sofia_smarthome_v1',
};

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'of', 'for',
  'what', 'was', 'that', 'earlier', 'about', 'with', 'this', 'my', 'i', 'me',
  'mentioned', 'told', 'you', 'line', 'idea', 'note',
]);

function extractKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
    )
  );
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    mirrorToIndexedDb(key, value);
  } catch (err) {
    console.warn('RoomDB write warning:', err);
  }
}

function mirrorToIndexedDb(key: string, value: unknown): void {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open('SofiaRoomDB', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv');
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, key);
    };
  } catch {
    // IndexedDB optional mirror
  }
}

const DEFAULT_NOTES: LifeNote[] = [
  {
    id: 'note-1',
    title: 'Midnight Rain Cinematic Reel Idea',
    content:
      'Slow-motion rain drops on Dhaka neon windshield, warm amber streetlight reflection, Bengali lo-fi voiceover about unfinished promises.',
    category: 'idea',
    tags: ['reel', 'cinematic', 'rain', 'dhaka', 'lofi'],
    linkedNoteIds: ['note-2'],
    locked: false,
    mood: 'calm',
    createdAt: Date.now() - 1000 * 60 * 60 * 28,
    updatedAt: Date.now() - 1000 * 60 * 60 * 28,
  },
  {
    id: 'note-2',
    title: 'Acoustic Song Line Fragment',
    content:
      '"মেঘলা শহরের শেষ আলোতে, তোমার নামটা এখনো বাজে অচেনা সুরে…" — F# minor arpeggio hook at 82 BPM.',
    category: 'song',
    tags: ['song', 'bengali', 'lyrics', 'acoustic', 'melody'],
    linkedNoteIds: ['note-1'],
    locked: false,
    mood: 'playful',
    createdAt: Date.now() - 1000 * 60 * 60 * 14,
    updatedAt: Date.now() - 1000 * 60 * 60 * 14,
  },
  {
    id: 'note-3',
    title: 'Private Recovery & Personal Journal',
    content:
      'Remember to keep late-night gaming sessions balanced with 7 hours of sleep and finish the Kotlin audio bridge module before Friday.',
    category: 'personal',
    tags: ['journal', 'sleep', 'kotlin', 'private'],
    linkedNoteIds: [],
    locked: true,
    mood: 'tired',
    createdAt: Date.now() - 1000 * 60 * 60 * 5,
    updatedAt: Date.now() - 1000 * 60 * 60 * 5,
  },
];

const DEFAULT_CLIPBOARD: ClipboardItem[] = [
  {
    id: 'clip-1',
    content: 'npx cap add android && npx cap sync android',
    kind: 'code',
    sourceLabel: 'Terminal Build',
    pinned: true,
    createdAt: Date.now() - 1000 * 60 * 45,
  },
  {
    id: 'clip-2',
    content: 'https://developer.android.com/jetpack/androidx/releases/room',
    kind: 'link',
    sourceLabel: 'Android Docs',
    pinned: false,
    createdAt: Date.now() - 1000 * 60 * 120,
  },
];

const DEFAULT_MOODS: MoodEntry[] = [
  { id: 'm-1', mood: 'calm', energy: 7, note: 'Focused deep work session', timestamp: Date.now() - 86400000 * 5 },
  { id: 'm-2', mood: 'playful', energy: 8, note: 'Evening eFootball match win', timestamp: Date.now() - 86400000 * 4 },
  { id: 'm-3', mood: 'stressed', energy: 4, note: 'Debugging Gradle sync issue', timestamp: Date.now() - 86400000 * 3 },
  { id: 'm-4', mood: 'happy', energy: 9, note: 'Fixed audio pipeline latency', timestamp: Date.now() - 86400000 * 2 },
  { id: 'm-5', mood: 'tired', energy: 5, note: 'Late night editing', timestamp: Date.now() - 86400000 * 1 },
  { id: 'm-6', mood: 'calm', energy: 8, note: 'Ready for today', timestamp: Date.now() - 3600000 * 2 },
];

const DEFAULT_EVENTS: EventReminder[] = [
  {
    id: 'ev-1',
    title: "Maa's Birthday",
    dateIso: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
    category: 'birthday',
    autoDraftWish:
      'শুভ জন্মদিন মা! তোমার ভালোবাসা আর আশীর্বাদেই আমার প্রতিটি দিন সুন্দর হয়। ভালো থেকো সবসময়।',
    completed: false,
  },
  {
    id: 'ev-2',
    title: 'Android APK Release Candidate',
    dateIso: new Date(Date.now() + 86400000 * 6).toISOString().slice(0, 10),
    category: 'deadline',
    autoDraftWish:
      'Milestone reminder: Run gradle assembleRelease, verify voice-print lock, and export signed AAB.',
    completed: false,
  },
];

const DEFAULT_ROUTINES: VoiceRoutine[] = [
  {
    id: 'gaming',
    name: 'Gaming Mode',
    triggerPhrase: 'Gaming Mode',
    description: 'Check live DNS/network ping, mute social notifications, and lock screen brightness.',
    active: false,
    steps: ['Measure RTT Ping', 'Mute Background Alerts', 'Lock Display Brightness'],
    themeOverride: 'nova_amber',
  },
  {
    id: 'night',
    name: 'Night Mode',
    triggerPhrase: 'Night Mode',
    description: 'Dim interface, enable warm eye comfort filter, turn on DND, and cue soft ambient audio.',
    active: false,
    steps: ['Dim Screen Luminance', 'Enable Eye Comfort Warmth', 'Activate DND & Whisper Tone'],
    themeOverride: 'stealth_dim',
  },
  {
    id: 'focus',
    name: 'Focus Mode',
    triggerPhrase: 'Focus Mode',
    description: 'Silence social distractions and start a 25-minute Pomodoro sprint with Arc Blue HUD.',
    active: false,
    steps: ['Mute Social Channels', 'Start 25:00 Pomodoro Timer', 'Switch to Maya Sharp Voice'],
    themeOverride: 'arc_blue',
  },
];

export const DEFAULT_MIXER: VoiceMixerSettings = {
  pitch: 1.0,
  speed: 1.0,
  warmth: 35,
  autoSwitchByMode: true,
  ttsEngine: 'gemini_live',
};

export const DEFAULT_SECURITY: SecurityConfig = {
  voicePrintEnrolled: false,
  voicePrintSignature: '',
  vaultLocked: false,
  pinCode: '2026',
  ownerName: 'Commander',
};

export const roomDbService = {
  // --- Life Notes & Auto-Context Linking ---
  getNotes(): LifeNote[] {
    const existing = readJson<LifeNote[] | null>(KEYS.NOTES, null);
    if (!existing) {
      writeJson(KEYS.NOTES, DEFAULT_NOTES);
      return DEFAULT_NOTES;
    }
    return existing;
  },

  saveNote(input: {
    title: string;
    content: string;
    category?: LifeNote['category'];
    tags?: string[];
    locked?: boolean;
    mood?: UserMood;
  }): LifeNote {
    const notes = this.getNotes();
    const keywords = Array.from(
      new Set([...(input.tags || []), ...extractKeywords(`${input.title} ${input.content}`)])
    ).slice(0, 8);

    // Auto-Context Linking: find existing notes sharing >= 1 meaningful keyword or same category
    const linkedIds: string[] = [];
    for (const existing of notes) {
      const existingKws = new Set([
        ...existing.tags.map((t) => t.toLowerCase()),
        ...extractKeywords(`${existing.title} ${existing.content}`),
      ]);
      const overlap = keywords.filter((k) => existingKws.has(k.toLowerCase()));
      if (overlap.length > 0 || (input.category && existing.category === input.category)) {
        linkedIds.push(existing.id);
      }
    }

    const newNote: LifeNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title.trim() || 'Untitled Note',
      content: input.content.trim(),
      category: input.category || 'idea',
      tags: keywords,
      linkedNoteIds: linkedIds.slice(0, 5),
      locked: Boolean(input.locked),
      mood: input.mood,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    // Update reciprocal links
    const updated = [
      newNote,
      ...notes.map((n) =>
        linkedIds.includes(n.id)
          ? { ...n, linkedNoteIds: Array.from(new Set([newNote.id, ...n.linkedNoteIds])).slice(0, 6) }
          : n
      ),
    ];
    writeJson(KEYS.NOTES, updated);
    return newNote;
  },

  deleteNote(id: string): void {
    const notes = this.getNotes().filter((n) => n.id !== id);
    writeJson(KEYS.NOTES, notes);
  },

  searchWithContextLinking(query: string, includeLocked = false): LifeNote[] {
    const notes = this.getNotes().filter((n) => includeLocked || !n.locked);
    if (!query.trim()) return notes;

    const qTokens = extractKeywords(query);
    const qLower = query.toLowerCase();

    const scored = notes.map((note) => {
      const haystack = `${note.title} ${note.content} ${note.tags.join(' ')} ${note.category}`.toLowerCase();
      let score = 0;
      if (haystack.includes(qLower)) score += 10;
      for (const tok of qTokens) {
        if (haystack.includes(tok)) score += 3;
      }
      // Boost if linked notes also match
      if (score > 0 && note.linkedNoteIds.length > 0) score += 1;
      return { note, score };
    });

    const directMatches = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    const resultIds = new Set(directMatches.map((m) => m.note.id));

    // Pull in auto-linked contextual notes
    for (const m of directMatches) {
      for (const linkedId of m.note.linkedNoteIds) {
        resultIds.add(linkedId);
      }
    }

    return notes.filter((n) => resultIds.has(n.id));
  },

  getContextSummaryForChat(query: string): string {
    const matches = this.searchWithContextLinking(query, false).slice(0, 3);
    if (matches.length === 0) return '';
    return matches
      .map((n) => `[${n.category.toUpperCase()}] ${n.title}: ${n.content}`)
      .join('\n');
  },

  // --- Clipboard Manager ---
  getClipboard(): ClipboardItem[] {
    const existing = readJson<ClipboardItem[] | null>(KEYS.CLIPBOARD, null);
    if (!existing) {
      writeJson(KEYS.CLIPBOARD, DEFAULT_CLIPBOARD);
      return DEFAULT_CLIPBOARD;
    }
    return existing;
  },

  addClipboardItem(content: string, sourceLabel = 'Quick Capture'): ClipboardItem {
    const trimmed = content.trim();
    const kind: ClipboardItem['kind'] = /^https?:\/\//i.test(trimmed)
      ? 'link'
      : /(const |function |import |class |npx |gradle|\{|\}|=>)/i.test(trimmed)
        ? 'code'
        : 'text';
    const item: ClipboardItem = {
      id: `clip-${Date.now()}`,
      content: trimmed,
      kind,
      sourceLabel,
      pinned: false,
      createdAt: Date.now(),
    };
    const next = [item, ...this.getClipboard().filter((c) => c.content !== trimmed)].slice(0, 40);
    writeJson(KEYS.CLIPBOARD, next);
    return item;
  },

  togglePinClipboard(id: string): ClipboardItem[] {
    const next = this.getClipboard().map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c));
    writeJson(KEYS.CLIPBOARD, next);
    return next;
  },

  deleteClipboardItem(id: string): ClipboardItem[] {
    const next = this.getClipboard().filter((c) => c.id !== id);
    writeJson(KEYS.CLIPBOARD, next);
    return next;
  },

  // --- Mood Timeline ---
  getMoods(): MoodEntry[] {
    const existing = readJson<MoodEntry[] | null>(KEYS.MOODS, null);
    if (!existing) {
      writeJson(KEYS.MOODS, DEFAULT_MOODS);
      return DEFAULT_MOODS;
    }
    return existing;
  },

  logMood(mood: UserMood, energy: number, note: string): MoodEntry[] {
    const entry: MoodEntry = {
      id: `m-${Date.now()}`,
      mood,
      energy,
      note,
      timestamp: Date.now(),
    };
    const next = [...this.getMoods(), entry].slice(-30);
    writeJson(KEYS.MOODS, next);
    return next;
  },

  // --- Event Tracker ---
  getEvents(): EventReminder[] {
    const existing = readJson<EventReminder[] | null>(KEYS.EVENTS, null);
    if (!existing) {
      writeJson(KEYS.EVENTS, DEFAULT_EVENTS);
      return DEFAULT_EVENTS;
    }
    return existing;
  },

  addEvent(input: Omit<EventReminder, 'id' | 'completed'>): EventReminder[] {
    const ev: EventReminder = {
      ...input,
      id: `ev-${Date.now()}`,
      completed: false,
    };
    const next = [ev, ...this.getEvents()];
    writeJson(KEYS.EVENTS, next);
    return next;
  },

  toggleEventComplete(id: string): EventReminder[] {
    const next = this.getEvents().map((e) => (e.id === id ? { ...e, completed: !e.completed } : e));
    writeJson(KEYS.EVENTS, next);
    return next;
  },

  // --- Routines ---
  getRoutines(): VoiceRoutine[] {
    const existing = readJson<VoiceRoutine[] | null>(KEYS.ROUTINES, null);
    if (!existing) {
      writeJson(KEYS.ROUTINES, DEFAULT_ROUTINES);
      return DEFAULT_ROUTINES;
    }
    return existing;
  },

  saveRoutines(routines: VoiceRoutine[]): void {
    writeJson(KEYS.ROUTINES, routines);
  },

  // --- Voice Mixer & Presets ---
  getMixerSettings(): VoiceMixerSettings {
    return readJson(KEYS.MIXER, DEFAULT_MIXER);
  },

  saveMixerSettings(settings: VoiceMixerSettings): void {
    writeJson(KEYS.MIXER, settings);
  },

  getVoicePresets(): VoicePreset[] {
    return readJson(KEYS.PRESETS, []);
  },

  saveVoicePreset(preset: Omit<VoicePreset, 'id' | 'createdAt'>): VoicePreset[] {
    const next: VoicePreset[] = [
      { ...preset, id: `vp-${Date.now()}`, createdAt: Date.now() },
      ...this.getVoicePresets(),
    ];
    writeJson(KEYS.PRESETS, next);
    return next;
  },

  // --- Security / Voice-Print ---
  getSecurityConfig(): SecurityConfig {
    return readJson(KEYS.SECURITY, DEFAULT_SECURITY);
  },

  saveSecurityConfig(config: SecurityConfig): void {
    writeJson(KEYS.SECURITY, config);
  },

  // --- Full Room DB Backup Export / Restore ---
  exportBackupJson(): string {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Sofia AI RoomDB',
      notes: this.getNotes(),
      clipboard: this.getClipboard(),
      moods: this.getMoods(),
      events: this.getEvents(),
      routines: this.getRoutines(),
      mixer: this.getMixerSettings(),
      presets: this.getVoicePresets(),
    };
    return JSON.stringify(payload, null, 2);
  },

  importBackupJson(raw: string): { ok: boolean; count: number } {
    const parsed = JSON.parse(raw);
    let count = 0;
    if (Array.isArray(parsed.notes)) {
      writeJson(KEYS.NOTES, parsed.notes);
      count += parsed.notes.length;
    }
    if (Array.isArray(parsed.clipboard)) {
      writeJson(KEYS.CLIPBOARD, parsed.clipboard);
      count += parsed.clipboard.length;
    }
    if (Array.isArray(parsed.moods)) {
      writeJson(KEYS.MOODS, parsed.moods);
      count += parsed.moods.length;
    }
    if (Array.isArray(parsed.events)) {
      writeJson(KEYS.EVENTS, parsed.events);
      count += parsed.events.length;
    }
    return { ok: true, count };
  },

  // --- Long-Term Memory Profile ---
  getUserMemory(): UserMemoryProfile {
    return readJson<UserMemoryProfile>(KEYS.MEMORY, {
      userName: 'Commander',
      preferredLanguage: 'English + Bengali (Banglish)',
      facts: [
        'Prefers dark cinematic JARVIS HUD aesthetics',
        'Builds Android apps and enjoys late-night gaming sessions',
      ],
      updatedAt: Date.now(),
    });
  },

  saveUserMemory(profile: UserMemoryProfile): UserMemoryProfile {
    const next = { ...profile, updatedAt: Date.now() };
    writeJson(KEYS.MEMORY, next);
    return next;
  },

  addUserFact(fact: string): UserMemoryProfile {
    const cur = this.getUserMemory();
    const cleaned = fact.trim();
    if (!cleaned || cur.facts.includes(cleaned)) return cur;
    return this.saveUserMemory({
      ...cur,
      facts: [cleaned, ...cur.facts].slice(0, 25),
    });
  },

  // --- Smart Home Hooks ---
  getSmartHomeDevices(): SmartHomeDevice[] {
    return readJson<SmartHomeDevice[]>(KEYS.SMARTHOME, [
      { id: 'sh-1', name: 'Studio Desk Lights', room: 'Workspace', kind: 'light', on: true, valueLabel: '75% Warm' },
      { id: 'sh-2', name: 'Bedroom AC', room: 'Bedroom', kind: 'ac', on: false, valueLabel: '24°C Eco' },
      { id: 'sh-3', name: 'Monitor RGB Halo', room: 'Workspace', kind: 'strip', on: true, valueLabel: 'Arc Blue' },
      { id: 'sh-4', name: 'Charging Dock Plug', room: 'Desk', kind: 'plug', on: true, valueLabel: '18W Active' },
    ]);
  },

  saveSmartHomeDevices(devices: SmartHomeDevice[]): void {
    writeJson(KEYS.SMARTHOME, devices);
  },
};

