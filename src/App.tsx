import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  BellRing,
  Cpu,
  Eye,
  Layers,
  Mic,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { EngineSecurity } from './components/EngineSecurity';
import { FloatingOrbBubble } from './components/FloatingOrbBubble';
import { HomeHud } from './components/HomeHud';
import { LifeVaultStudio } from './components/LifeVaultStudio';
import { ModesRoutines } from './components/ModesRoutines';
import { MultimodalLens } from './components/MultimodalLens';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { VoiceStudio } from './components/VoiceStudio';
import { AMBIENT_TRACKS, audioService } from './services/audioService';
import { deviceControlService, THEME_PALETTES } from './services/deviceControlService';
import { geminiLiveService } from './services/geminiLiveService';
import { roomDbService } from './services/roomDbService';
import {
  AlarmItem,
  ChatMessage,
  DeviceDiagnostics,
  OrbState,
  OsControlState,
  PersonaMode,
  ProactiveAlert,
  SecurityConfig,
  SmartHomeDevice,
  ThemeReactorKey,
  ToolActionPayload,
  UserMemoryProfile,
  VoiceId,
  VoiceMixerSettings,
  VoicePreset,
  VoiceRoutine,
} from './services/types';
import { getAutoVoiceForMode, getVoiceProfile, voiceRouterService } from './services/voiceRouterService';
import { wakeWordService } from './services/wakeWordService';

type NavTab = 'hud' | 'voice' | 'modes' | 'lens' | 'vault' | 'engine';

const INITIAL_DIAGNOSTICS: DeviceDiagnostics = {
  ramUsedPercent: 44,
  ramLabel: '3.5 / 8 GB',
  cpuCores: 8,
  cpuLoadPercent: 21,
  batteryLevel: 84,
  batteryCharging: true,
  batteryTempC: 33.1,
  networkPingMs: 22,
  networkType: 'WIFI',
  online: true,
};

const INITIAL_OS: OsControlState = {
  brightness: 100,
  volume: 85,
  eyeComfort: false,
  dnd: false,
  flashlight: false,
  brightnessLocked: false,
  mediaPlaying: false,
  mediaTrackIndex: 0,
  mediaTrackName: AMBIENT_TRACKS[0].name,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('hud');
  const [lensInitialSubMode, setLensInitialSubMode] = useState<'camera' | 'screen' | 'translator'>('camera');

  // Core Persona & Theme Reactor
  const [personaMode, setPersonaMode] = useState<PersonaMode>('normal');
  const [roastMode, setRoastMode] = useState(false);
  const [whisperMode, setWhisperMode] = useState(false);
  const [themeOverride, setThemeOverride] = useState<ThemeReactorKey | null>(null);
  const [activeVoiceId, setActiveVoiceId] = useState<VoiceId>('sofia');

  // OS Control State, Smart Home & Alarms
  const [osState, setOsState] = useState<OsControlState>(INITIAL_OS);
  const [alarms, setAlarms] = useState<AlarmItem[]>([]);
  const [smartHomeDevices, setSmartHomeDevices] = useState<SmartHomeDevice[]>(() =>
    roomDbService.getSmartHomeDevices()
  );

  // Mixer & Presets
  const [mixer, setMixer] = useState<VoiceMixerSettings>(() => roomDbService.getMixerSettings());
  const [presets, setPresets] = useState<VoicePreset[]>(() => roomDbService.getVoicePresets());

  // Room DB State & Long-Term Memory
  const [notes, setNotes] = useState(() => roomDbService.getNotes());
  const [clipboard, setClipboard] = useState(() => roomDbService.getClipboard());
  const [moods, setMoods] = useState(() => roomDbService.getMoods());
  const [events, setEvents] = useState(() => roomDbService.getEvents());
  const [routines, setRoutines] = useState<VoiceRoutine[]>(() => roomDbService.getRoutines());
  const [security, setSecurity] = useState<SecurityConfig>(() => roomDbService.getSecurityConfig());
  const [userMemory, setUserMemory] = useState<UserMemoryProfile>(() => roomDbService.getUserMemory());
  const [vaultUnlocked, setVaultUnlocked] = useState(false);

  // Live Session, Wake Word, VAD & Proactive Mode
  const [liveStatus, setLiveStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [liveError, setLiveError] = useState('');
  const [isSpeakingText, setIsSpeakingText] = useState(false);
  const [liveOutputPlaying, setLiveOutputPlaying] = useState(false);
  const [autoSpeakReplies, setAutoSpeakReplies] = useState(true);
  const [silenceSeconds, setSilenceSeconds] = useState(15);
  const [vadHangoverMs, setVadHangoverMs] = useState(1100);
  const [floatingOrbVisible, setFloatingOrbVisible] = useState(false);

  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [wakeWordStatus, setWakeWordStatus] = useState<'off' | 'armed' | 'triggered' | 'unsupported'>('off');
  const [wakeWordDetail, setWakeWordDetail] = useState<string | undefined>(undefined);

  const [proactiveMode, setProactiveMode] = useState(true);
  const [proactiveAlert, setProactiveAlert] = useState<ProactiveAlert | null>(null);

  // AI Router & Pomodoro
  const [forceModel, setForceModel] = useState<'auto' | 'gemini-helium' | 'gemini-4-hydrogen'>('auto');
  const [pomodoroSecondsLeft, setPomodoroSecondsLeft] = useState(25 * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DeviceDiagnostics>(INITIAL_DIAGNOSTICS);

  // Chat Feed
  const [sendingChat, setSendingChat] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const mem = roomDbService.getUserMemory();
    return [
      {
        id: 'welcome-1',
        role: 'assistant',
        text: `হুম, সব সিস্টেম অনলাইন ${mem.userName}! আমি সোফিয়া—তোমার পার্সোনাল এআই ও লাইফ ওএস। কথা বলো বা নিচে লিখে দাও, কী নিয়ে শুরু করব আজ?`,
        timestamp: Date.now(),
        modelUsed: 'gemini-helium',
        detectedMood: 'calm',
      },
    ];
  });

  // Compute Dynamic Theme Reactor
  const derivedThemeKey: ThemeReactorKey =
    themeOverride ||
    (whisperMode
      ? 'stealth_dim'
      : personaMode === 'gf' || personaMode === 'wife'
        ? 'quantum_violet'
        : personaMode === 'best_friend' || roastMode
          ? 'nova_amber'
          : 'arc_blue');

  const palette = THEME_PALETTES[derivedThemeKey];

  // Derive 4-state Holographic Orb status
  const orbState: OrbState = sendingChat
    ? 'thinking'
    : isSpeakingText || liveOutputPlaying
      ? 'speaking'
      : liveStatus === 'connected'
        ? 'listening'
        : 'idle';

  const refreshRoomData = useCallback(() => {
    setNotes(roomDbService.getNotes());
    setClipboard(roomDbService.getClipboard());
    setMoods(roomDbService.getMoods());
    setEvents(roomDbService.getEvents());
    setRoutines(roomDbService.getRoutines());
    setPresets(roomDbService.getVoicePresets());
    setUserMemory(roomDbService.getUserMemory());
    setSmartHomeDevices(roomDbService.getSmartHomeDevices());
  }, []);

  const updateOs = useCallback((patch: Partial<OsControlState>) => {
    setOsState((prev) => {
      const next = { ...prev, ...patch };
      if (typeof patch.volume === 'number') {
        audioService.setMasterVolume(patch.volume);
      }
      if (typeof patch.flashlight === 'boolean') {
        deviceControlService.toggleHardwareTorch(patch.flashlight);
      }
      return next;
    });
  }, []);

  const handleControlMedia = useCallback(
    (action: 'play' | 'pause' | 'next' | 'previous' | 'volume_up' | 'volume_down') => {
      setOsState((prev) => {
        if (action === 'play') {
          audioService.startAmbientMedia(prev.mediaTrackIndex);
          return { ...prev, mediaPlaying: true };
        }
        if (action === 'pause') {
          audioService.stopAmbientMedia();
          return { ...prev, mediaPlaying: false };
        }
        if (action === 'next' || action === 'previous') {
          const dir = action === 'next' ? 1 : -1;
          const nextIdx =
            (prev.mediaTrackIndex + dir + AMBIENT_TRACKS.length) % AMBIENT_TRACKS.length;
          if (prev.mediaPlaying) {
            audioService.startAmbientMedia(nextIdx);
          }
          return {
            ...prev,
            mediaTrackIndex: nextIdx,
            mediaTrackName: AMBIENT_TRACKS[nextIdx].name,
          };
        }
        if (action === 'volume_up' || action === 'volume_down') {
          const nextVol =
            action === 'volume_up'
              ? Math.min(100, prev.volume + 15)
              : Math.max(0, prev.volume - 15);
          audioService.setMasterVolume(nextVol);
          return { ...prev, volume: nextVol };
        }
        return prev;
      });
    },
    []
  );

  const scheduleAlarm = useCallback((seconds: number, label: string) => {
    const id = `alarm-${Date.now()}`;
    setAlarms((prev) => [
      ...prev,
      { id, label, triggerAt: Date.now() + seconds * 1000, ringing: false },
    ]);
  }, []);

  const handleToggleSmartHome = useCallback((id: string) => {
    setSmartHomeDevices((prev) => {
      const next = prev.map((d) => (d.id === id ? { ...d, on: !d.on } : d));
      roomDbService.saveSmartHomeDevices(next);
      return next;
    });
  }, []);

  // Poll audioService playing status so Orb reflects Live audio output accurately
  useEffect(() => {
    if (liveStatus !== 'connected') {
      setLiveOutputPlaying(false);
      return;
    }
    const id = window.setInterval(() => {
      setLiveOutputPlaying(audioService.getIsPlaying());
    }, 150);
    return () => window.clearInterval(id);
  }, [liveStatus]);

  // Sync Smart Turn VAD Hangover ms
  useEffect(() => {
    audioService.setVadHangoverMs(vadHangoverMs);
  }, [vadHangoverMs]);

  // Poll alarms every second
  useEffect(() => {
    if (alarms.length === 0) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setAlarms((prev) =>
        prev.map((al) => {
          if (!al.ringing && now >= al.triggerAt) {
            if (!osState.dnd) {
              audioService.playAlarmChime();
            }
            return { ...al, ringing: true };
          }
          return al;
        })
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [alarms.length, osState.dnd]);

  // Poll real device diagnostics every 5 seconds
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      const diag = await deviceControlService.collectDiagnostics();
      if (mounted) setDiagnostics(diag);
    };
    poll();
    const id = window.setInterval(poll, 5000);
    return () => {
      mounted = false;
      window.clearInterval(id);
    };
  }, []);

  // Pomodoro Timer tick
  useEffect(() => {
    if (!pomodoroRunning) return;
    const id = window.setInterval(() => {
      setPomodoroSecondsLeft((prev) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          if (!osState.dnd) audioService.playAlarmChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomodoroRunning, osState.dnd]);

  // Proactive Mode notifications (upcoming reminders, thermal/battery, or evening check-in)
  const buildProactiveNotice = useCallback((): ProactiveAlert | null => {
    const upcoming = events.find((e) => !e.completed);
    if (diagnostics.batteryLevel <= 20 && !diagnostics.batteryCharging) {
      return {
        id: `pro-${Date.now()}`,
        title: 'Proactive Battery Advisory',
        message: `Battery is down to ${diagnostics.batteryLevel}%. Want me to switch on Night Eco dimming or enable Charging Dock Plug?`,
        kind: 'system',
        createdAt: Date.now(),
      };
    }
    if (upcoming) {
      return {
        id: `pro-${Date.now()}`,
        title: `Upcoming Reminder · ${upcoming.title}`,
        message: `Scheduled for ${upcoming.dateIso}. Draft ready: "${upcoming.autoDraftWish}"`,
        kind: 'reminder',
        createdAt: Date.now(),
      };
    }
    return {
      id: `pro-${Date.now()}`,
      title: 'Proactive Wellness Check-in',
      message: `Hey ${userMemory.userName}, you've been focused a while. Remember to stretch, drink water, and let me know if you want ambient music.`,
      kind: 'wellness',
      createdAt: Date.now(),
    };
  }, [diagnostics.batteryCharging, diagnostics.batteryLevel, events, userMemory.userName]);

  useEffect(() => {
    if (!proactiveMode) {
      setProactiveAlert(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setProactiveAlert((cur) => cur || buildProactiveNotice());
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [proactiveMode, buildProactiveNotice]);

  // Keep Live service synced with mixer settings
  useEffect(() => {
    geminiLiveService.updateMixer(mixer);
  }, [mixer]);

  // Apply Whisper volume to audio service
  useEffect(() => {
    audioService.setWhisperMode(whisperMode);
  }, [whisperMode]);

  // Clean up Live WebSocket, wake word & media on unmount
  useEffect(() => {
    return () => {
      wakeWordService.stop();
      geminiLiveService.disconnect();
      audioService.stopAmbientMedia();
      deviceControlService.toggleHardwareTorch(false);
    };
  }, []);

  // Execute client-side OS, Memory, and Smart Home effects triggered by Gemini Function Calling
  const applyToolActions = useCallback(
    (actions: ToolActionPayload[]) => {
      for (const act of actions) {
        if (act.name === 'saveLifeNote') {
          const title = String(act.args.title || 'Voice Note');
          const content = String(act.args.content || '');
          const category =
            (act.args.category as 'idea' | 'song' | 'personal' | 'code' | 'journal') || 'idea';
          const tags = Array.isArray(act.args.tags) ? act.args.tags.map(String) : [];
          if (content) {
            roomDbService.saveNote({ title, content, category, tags });
            refreshRoomData();
          }
        } else if (act.name === 'rememberUserFact') {
          let nextMem = roomDbService.getUserMemory();
          if (typeof act.args.userName === 'string' && act.args.userName.trim()) {
            nextMem = roomDbService.saveUserMemory({
              ...nextMem,
              userName: act.args.userName.trim(),
            });
          }
          if (typeof act.args.fact === 'string' && act.args.fact.trim()) {
            nextMem = roomDbService.addUserFact(act.args.fact.trim());
          }
          setUserMemory(nextMem);
        } else if (act.name === 'smartHomeControl') {
          const target = String(act.args.deviceName || '').toLowerCase();
          const powerOn = Boolean(act.args.powerOn);
          const valueLabel = typeof act.args.valueLabel === 'string' ? act.args.valueLabel : undefined;
          setSmartHomeDevices((prev) => {
            const next = prev.map((d) => {
              if (target === 'all' || d.name.toLowerCase().includes(target) || d.kind === target) {
                return { ...d, on: powerOn, valueLabel: valueLabel || d.valueLabel };
              }
              return d;
            });
            roomDbService.saveSmartHomeDevices(next);
            return next;
          });
        } else if (act.name === 'playYouTubeOrMusic') {
          const platform = String(act.args.platform || '').toLowerCase();
          if (platform === 'ambient') {
            handleControlMedia('play');
          }
        } else if (act.name === 'toggleSystemSetting') {
          const setting = String(act.args.setting || '');
          const enabled = Boolean(act.args.enabled);
          if (setting === 'whisper_mode') {
            setWhisperMode(enabled);
          } else if (setting === 'dnd') {
            updateOs({ dnd: enabled });
          } else if (setting === 'eye_comfort') {
            updateOs({ eyeComfort: enabled });
          } else if (setting === 'flashlight') {
            updateOs({ flashlight: enabled });
          } else if (setting === 'brightness_lock') {
            updateOs({ brightnessLocked: enabled });
          } else if (setting === 'night_mode' || setting === 'gaming_mode' || setting === 'focus_mode') {
            const routineId = setting.replace('_mode', '');
            setRoutines((prev) => {
              const next = prev.map((r) => (r.id === routineId ? { ...r, active: enabled } : r));
              roomDbService.saveRoutines(next);
              return next;
            });
            if (routineId === 'focus') {
              setPomodoroRunning(enabled);
              if (enabled) setPomodoroSecondsLeft(25 * 60);
              updateOs({ dnd: enabled });
            }
            if (routineId === 'night') {
              setWhisperMode(enabled);
              updateOs({
                eyeComfort: enabled,
                dnd: enabled,
                brightness: enabled ? 68 : 100,
              });
            }
            if (routineId === 'gaming') {
              updateOs({ dnd: enabled, brightnessLocked: enabled });
            }
          }
        } else if (act.name === 'controlMedia') {
          const action = String(act.args.action || 'play') as
            | 'play'
            | 'pause'
            | 'next'
            | 'previous'
            | 'volume_up'
            | 'volume_down';
          handleControlMedia(action);
        } else if (act.name === 'setAlarm') {
          const secs = Math.max(5, Number(act.args.seconds || 60));
          const label = String(act.args.label || 'Sofia Alarm');
          scheduleAlarm(secs, label);
        } else if (act.name === 'adjustDeviceControl') {
          const ctrl = String(act.args.control || '');
          const lvl = Math.max(0, Math.min(100, Number(act.args.level ?? 80)));
          if (ctrl === 'brightness') updateOs({ brightness: Math.max(45, lvl) });
          if (ctrl === 'volume') updateOs({ volume: lvl });
        } else if (act.name === 'openWebsite' && typeof act.args.url === 'string') {
          roomDbService.addClipboardItem(act.args.url, String(act.args.label || 'Sofia Link'));
          refreshRoomData();
        }
      }
    },
    [handleControlMedia, refreshRoomData, scheduleAlarm, updateOs]
  );

  const speakWithActiveVoice = useCallback(
    async (text: string) => {
      setIsSpeakingText(true);
      try {
        await voiceRouterService.speak(text, activeVoiceId, mixer, { whisperMode });
      } finally {
        setIsSpeakingText(false);
      }
    },
    [activeVoiceId, mixer, whisperMode]
  );

  const handleChangePersona = (mode: PersonaMode) => {
    setPersonaMode(mode);
    setThemeOverride(null);
    let nextVoice = activeVoiceId;
    if (mixer.autoSwitchByMode) {
      nextVoice = getAutoVoiceForMode(mode, whisperMode);
      setActiveVoiceId(nextVoice);
    }
    if (liveStatus === 'connected') {
      geminiLiveService.sendContextUpdate({
        personaMode: mode,
        roastMode,
        whisperMode,
        voiceName: getVoiceProfile(nextVoice).name,
      });
    }
  };

  const handleToggleWhisper = () => {
    const next = !whisperMode;
    setWhisperMode(next);
    if (mixer.autoSwitchByMode) {
      setActiveVoiceId(getAutoVoiceForMode(personaMode, next));
    }
    if (liveStatus === 'connected') {
      geminiLiveService.sendContextUpdate({
        personaMode,
        roastMode,
        whisperMode: next,
        voiceName: getVoiceProfile(activeVoiceId).name,
      });
    }
  };

  const handleToggleRoast = () => {
    const next = !roastMode;
    setRoastMode(next);
    if (liveStatus === 'connected') {
      geminiLiveService.sendContextUpdate({
        personaMode,
        roastMode: next,
        whisperMode,
        voiceName: getVoiceProfile(activeVoiceId).name,
      });
    }
  };

  const startLiveSession = useCallback(async () => {
    setLiveError('');
    await geminiLiveService.connectLive({
      personaMode,
      roastMode,
      whisperMode,
      voiceId: activeVoiceId,
      silenceSeconds,
      handlers: {
        onStatusChange: (status, detail) => {
          setLiveStatus(status);
          if (detail) setLiveError(detail);
        },
        onInputTranscript: (text) => {
          setMessages((prev) => [
            ...prev,
            {
              id: `u-live-${Date.now()}-${Math.random()}`,
              role: 'user',
              text,
              timestamp: Date.now(),
            },
          ]);
        },
        onOutputTranscript: (text) => {
          setMessages((prev) => [
            ...prev,
            {
              id: `a-live-${Date.now()}-${Math.random()}`,
              role: 'assistant',
              text,
              timestamp: Date.now(),
              modelUsed: 'gemini-4-live',
            },
          ]);
        },
        onInterrupted: () => {
          setIsSpeakingText(false);
          setLiveOutputPlaying(false);
        },
        onTurnComplete: () => {
          setIsSpeakingText(false);
          setLiveOutputPlaying(false);
        },
        onToolAction: (action) => {
          applyToolActions([action]);
        },
        onSilenceCheckIn: () => {},
        onWhisperDetected: (isWhisper) => {
          if (isWhisper && !whisperMode) {
            setWhisperMode(true);
          }
        },
      },
    });
  }, [activeVoiceId, applyToolActions, personaMode, roastMode, silenceSeconds, whisperMode]);

  const handleToggleLive = useCallback(async () => {
    if (liveStatus === 'connected' || liveStatus === 'connecting') {
      geminiLiveService.disconnect();
      setLiveStatus('disconnected');
      return;
    }
    if (wakeWordEnabled) {
      wakeWordService.stop((st) => setWakeWordStatus(st));
      setWakeWordEnabled(false);
    }
    await startLiveSession();
  }, [liveStatus, startLiveSession, wakeWordEnabled]);

  const handleToggleWakeWord = useCallback(() => {
    if (wakeWordEnabled) {
      wakeWordService.stop((st, det) => {
        setWakeWordStatus(st);
        setWakeWordDetail(det);
      });
      setWakeWordEnabled(false);
      return;
    }
    setWakeWordEnabled(true);
    wakeWordService.start(
      () => {
        // Triggered on "Hey Sofia"
        audioService.playWakeChime();
        wakeWordService.stop((st) => setWakeWordStatus(st));
        setWakeWordEnabled(false);
        if (liveStatus !== 'connected' && liveStatus !== 'connecting') {
          startLiveSession();
        }
      },
      (st, det) => {
        setWakeWordStatus(st);
        setWakeWordDetail(det);
        if (st === 'unsupported') {
          setWakeWordEnabled(false);
        }
      }
    );
  }, [liveStatus, startLiveSession, wakeWordEnabled]);

  const handleToggleProactive = () => {
    const next = !proactiveMode;
    setProactiveMode(next);
    if (next) {
      const alert = buildProactiveNotice();
      setProactiveAlert(alert);
    } else {
      setProactiveAlert(null);
    }
  };

  const handleSendMessage = async (text: string): Promise<string> => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);

    // Fast local OS hardware bridge when offline
    if (!navigator.onLine) {
      const offlineRes = deviceControlService.executeOfflineCommand(text, osState);
      if (offlineRes.osPatch) updateOs(offlineRes.osPatch);
      if (offlineRes.alarmSeconds) {
        scheduleAlarm(offlineRes.alarmSeconds, offlineRes.alarmLabel || 'Offline Alarm');
      }
      const replyText = offlineRes.handled
        ? offlineRes.responseText
        : 'You are currently offline. Local OS commands (flashlight, alarm, volume, brightness, DND, time) are active.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a-off-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: Date.now(),
          modelUsed: 'offline-local-bridge',
        },
      ]);
      if (autoSpeakReplies) speakWithActiveVoice(replyText);
      return replyText;
    }

    setSendingChat(true);
    try {
      const vaultContext = roomDbService.getContextSummaryForChat(text);
      const res = await geminiLiveService.sendChat({
        message: text,
        history: messages,
        personaMode,
        roastMode,
        whisperMode,
        voiceName: getVoiceProfile(activeVoiceId).name,
        forceModel,
        deviceSnapshot: diagnostics,
        recentNotesSummary: vaultContext,
        userMemory: {
          userName: userMemory.userName,
          preferredLanguage: userMemory.preferredLanguage,
          facts: userMemory.facts,
        },
      });

      if (res.actions && res.actions.length > 0) {
        applyToolActions(res.actions);
      }

      if (res.detectedMood && res.detectedMood !== 'calm') {
        roomDbService.logMood(res.detectedMood, 6, `Detected from chat: "${text.slice(0, 48)}"`);
        setMoods(roomDbService.getMoods());
      }

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        timestamp: Date.now(),
        modelUsed: res.modelUsed,
        routingReason: res.routingReason,
        detectedMood: res.detectedMood,
        sources: res.sources,
        actions: res.actions,
        whisper: whisperMode,
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (autoSpeakReplies && liveStatus !== 'connected') {
        speakWithActiveVoice(res.reply);
      }
      return res.reply;
    } catch (err) {
      // Fallback to local OS command handler if cloud endpoint fails
      const localFallback = deviceControlService.executeOfflineCommand(text, osState);
      if (localFallback.handled) {
        if (localFallback.osPatch) updateOs(localFallback.osPatch);
        if (localFallback.alarmSeconds) {
          scheduleAlarm(localFallback.alarmSeconds, localFallback.alarmLabel || 'Local Alarm');
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `a-local-${Date.now()}`,
            role: 'assistant',
            text: localFallback.responseText,
            timestamp: Date.now(),
            modelUsed: 'local-os-bridge',
          },
        ]);
        return localFallback.responseText;
      }

      const errText = err instanceof Error ? err.message : 'Unable to reach Sofia core';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: `Connection issue: ${errText}`,
          timestamp: Date.now(),
        },
      ]);
      return errText;
    } finally {
      setSendingChat(false);
    }
  };

  const handleToggleRoutine = (routineId: string) => {
    const next = routines.map((r) => (r.id === routineId ? { ...r, active: !r.active } : r));
    const toggled = next.find((r) => r.id === routineId);
    setRoutines(next);
    roomDbService.saveRoutines(next);

    if (toggled) {
      if (routineId === 'focus') {
        if (toggled.active) {
          setPomodoroSecondsLeft(25 * 60);
          setPomodoroRunning(true);
          setActiveVoiceId('maya');
          updateOs({ dnd: true });
        } else {
          setPomodoroRunning(false);
          updateOs({ dnd: false });
        }
      }
      if (routineId === 'night') {
        setWhisperMode(toggled.active);
        if (toggled.active) {
          setActiveVoiceId('ananya');
          updateOs({ eyeComfort: true, dnd: true, brightness: 68 });
          handleControlMedia('play');
        } else {
          updateOs({ eyeComfort: false, dnd: false, brightness: 100 });
          handleControlMedia('pause');
        }
      }
      if (routineId === 'gaming') {
        if (toggled.active) {
          setThemeOverride('nova_amber');
          updateOs({ dnd: true, brightnessLocked: true });
        } else {
          setThemeOverride(null);
          updateOs({ dnd: false, brightnessLocked: false });
        }
      }
    }
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'hud', label: 'Home HUD', icon: Sparkles },
    { id: 'voice', label: 'Voices', icon: Sliders },
    { id: 'modes', label: 'Routines', icon: Layers },
    { id: 'lens', label: 'Lens', icon: Eye },
    { id: 'vault', label: 'Vault', icon: Archive },
    { id: 'engine', label: 'Engine', icon: Cpu },
  ];

  const nightDimOverlay = osState.eyeComfort || routines.some((r) => r.id === 'night' && r.active);
  const ringingAlarms = alarms.filter((a) => a.ringing);

  return (
    <div
      className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col lg:flex-row transition-[filter] duration-200"
      style={{ filter: `brightness(${osState.brightness}%)` }}
    >
      {/* Eye Comfort Warm Filter Overlay */}
      {nightDimOverlay && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-40 bg-amber-950/20"
        />
      )}

      {/* Flashlight Torch Screen Glow Indicator */}
      {osState.flashlight && (
        <div
          aria-hidden="true"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-b-xl bg-amber-300 text-slate-950 text-xs font-semibold shadow-lg"
        >
          OS Flashlight Active
        </div>
      )}

      {/* Active Ringing Alarm Banner */}
      {ringingAlarms.length > 0 && (
        <div className="fixed top-16 right-4 z-50 w-[min(92vw,340px)] rounded-2xl bg-[#131926] border border-amber-400/50 p-4 shadow-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BellRing className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">
                {ringingAlarms[0].label}
              </div>
              <div className="text-xs text-amber-300">Sofia OS Alarm Triggered</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setAlarms((prev) => prev.filter((a) => a.id !== ringingAlarms[0].id))
            }
            className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-semibold shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0A0E17] border-r border-white/8 p-5 justify-between">
        <div className="space-y-8">
          <div className="px-2">
            <h1 className="text-xl font-bold tracking-tight text-white">Sofia AI</h1>
            <p className="text-xs text-slate-400 mt-0.5">Personal Android Life OS</p>
          </div>

          <nav className="space-y-1.5" aria-label="Main Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/10 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-white/8">
          <button
            type="button"
            onClick={() => setFloatingOrbVisible((v) => !v)}
            className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              floatingOrbVisible
                ? 'bg-white/10 border-white/25 text-white'
                : 'bg-[#07090E] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            {floatingOrbVisible ? 'Hide Floating Bubble' : 'Enable Floating Bubble'}
          </button>
          <div className="px-2 text-xs text-slate-500">
            Theme: {palette.label} · Voice: {getVoiceProfile(activeVoiceId).name}
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-8 min-w-0">
        {/* Top Bar Contract: Brand / Breadcrumb — Primary Action */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 bg-[#07090E]/90 backdrop-blur-md border-b border-white/8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden text-base font-bold text-white whitespace-nowrap shrink-0">
              Sofia AI
            </span>
            <span className="hidden lg:inline text-sm font-medium text-slate-300 whitespace-nowrap truncate">
              {navItems.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setFloatingOrbVisible((v) => !v)}
              className="lg:hidden min-h-[38px] px-3 rounded-lg bg-[#0D111A] border border-white/10 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
            >
              {floatingOrbVisible ? 'Bubble On' : 'Bubble'}
            </button>
            <button
              type="button"
              onClick={handleToggleLive}
              className="min-h-[38px] px-4 rounded-lg text-xs font-medium text-slate-950 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: liveStatus === 'connected' ? '#EF4444' : palette.primaryHex,
                color: liveStatus === 'connected' ? '#FFFFFF' : '#07090E',
              }}
            >
              <Mic className="w-3.5 h-3.5" />
              {liveStatus === 'connected' ? 'End Live' : 'Live Voice'}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto p-3.5 sm:p-6 min-w-0">
          {activeTab === 'hud' && (
            <HomeHud
              themeKey={derivedThemeKey}
              orbState={orbState}
              personaMode={personaMode}
              roastMode={roastMode}
              whisperMode={whisperMode}
              wakeWordEnabled={wakeWordEnabled}
              wakeWordStatus={wakeWordStatus}
              wakeWordDetail={wakeWordDetail}
              proactiveMode={proactiveMode}
              proactiveAlert={proactiveAlert}
              activeVoiceId={activeVoiceId}
              liveStatus={liveStatus}
              liveError={liveError}
              isSpeakingText={isSpeakingText}
              autoSpeakReplies={autoSpeakReplies}
              silenceSeconds={silenceSeconds}
              vadHangoverMs={vadHangoverMs}
              diagnostics={diagnostics}
              osState={osState}
              alarms={alarms}
              smartHomeDevices={smartHomeDevices}
              messages={messages}
              sendingChat={sendingChat}
              onToggleLive={handleToggleLive}
              onStopSpeaking={() => {
                audioService.stopOutputPlayback();
                setIsSpeakingText(false);
                setLiveOutputPlaying(false);
              }}
              onChangePersona={handleChangePersona}
              onToggleRoast={handleToggleRoast}
              onToggleWhisper={handleToggleWhisper}
              onToggleWakeWord={handleToggleWakeWord}
              onToggleProactive={handleToggleProactive}
              onDismissProactive={() => setProactiveAlert(null)}
              onSpeakText={(txt) => speakWithActiveVoice(txt)}
              onChangeVoice={(id) => setActiveVoiceId(id)}
              onToggleAutoSpeak={() => setAutoSpeakReplies((a) => !a)}
              onChangeSilenceSeconds={setSilenceSeconds}
              onChangeVadHangover={setVadHangoverMs}
              onSendMessage={handleSendMessage}
              onNavigateLens={(sub) => {
                setLensInitialSubMode(sub);
                setActiveTab('lens');
              }}
              onUpdateOs={updateOs}
              onControlMedia={handleControlMedia}
              onDismissAlarm={(id) => setAlarms((prev) => prev.filter((a) => a.id !== id))}
              onToggleSmartHome={handleToggleSmartHome}
            />
          )}

          {activeTab === 'voice' && (
            <VoiceStudio
              themeKey={derivedThemeKey}
              activeVoiceId={activeVoiceId}
              mixer={mixer}
              presets={presets}
              whisperMode={whisperMode}
              onSelectVoice={(id) => {
                setActiveVoiceId(id);
                const prof = getVoiceProfile(id);
                const updatedMixer = {
                  ...mixer,
                  pitch: prof.defaultPitch,
                  speed: prof.defaultSpeed,
                  warmth: prof.defaultWarmth,
                };
                setMixer(updatedMixer);
                roomDbService.saveMixerSettings(updatedMixer);
              }}
              onUpdateMixer={(next) => {
                setMixer(next);
                roomDbService.saveMixerSettings(next);
              }}
              onSavePreset={(name) => {
                const updated = roomDbService.saveVoicePreset({
                  name,
                  voiceId: activeVoiceId,
                  pitch: mixer.pitch,
                  speed: mixer.speed,
                  warmth: mixer.warmth,
                });
                setPresets(updated);
              }}
              onApplyPreset={(preset) => {
                setActiveVoiceId(preset.voiceId);
                const next = {
                  ...mixer,
                  pitch: preset.pitch,
                  speed: preset.speed,
                  warmth: preset.warmth,
                };
                setMixer(next);
                roomDbService.saveMixerSettings(next);
              }}
            />
          )}

          {activeTab === 'modes' && (
            <ModesRoutines
              themeKey={derivedThemeKey}
              personaMode={personaMode}
              roastMode={roastMode}
              routines={routines}
              pomodoroSecondsLeft={pomodoroSecondsLeft}
              pomodoroRunning={pomodoroRunning}
              diagnostics={diagnostics}
              notes={notes}
              events={events}
              onChangePersona={handleChangePersona}
              onToggleRoast={handleToggleRoast}
              onSelectTheme={(k) => setThemeOverride(k)}
              onToggleRoutine={handleToggleRoutine}
              onResetPomodoro={() => {
                setPomodoroSecondsLeft(25 * 60);
                setPomodoroRunning(false);
              }}
              onSpeakBriefing={(txt) => speakWithActiveVoice(txt)}
            />
          )}

          {activeTab === 'lens' && (
            <MultimodalLens
              themeKey={derivedThemeKey}
              initialSubMode={lensInitialSubMode}
              onSpeakText={(txt) => speakWithActiveVoice(txt)}
            />
          )}

          {activeTab === 'vault' && (
            <LifeVaultStudio
              themeKey={derivedThemeKey}
              notes={notes}
              clipboard={clipboard}
              moods={moods}
              events={events}
              security={security}
              userMemory={userMemory}
              vaultUnlocked={vaultUnlocked}
              onRefreshData={refreshRoomData}
              onUpdateUserMemory={(next) => {
                const saved = roomDbService.saveUserMemory(next);
                setUserMemory(saved);
              }}
              onUnlockRequest={(pin) => {
                if (pin === security.pinCode) {
                  setVaultUnlocked(true);
                  return true;
                }
                return false;
              }}
            />
          )}

          {activeTab === 'engine' && (
            <EngineSecurity
              themeKey={derivedThemeKey}
              forceModel={forceModel}
              security={security}
              vaultUnlocked={vaultUnlocked}
              onChangeForceModel={setForceModel}
              onUpdateSecurity={(next) => {
                setSecurity(next);
                roomDbService.saveSecurityConfig(next);
              }}
              onToggleVaultLock={() => setVaultUnlocked((u) => !u)}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb Navigation Bar (compact <= 15% cap) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#0A0E17]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-6 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              style={{ color: active ? palette.primaryHex : '#94A3B8' }}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium truncate max-w-full px-1">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Always-on-Top Draggable Floating Orb Overlay */}
      <FloatingOrbBubble
        visible={floatingOrbVisible}
        themeKey={derivedThemeKey}
        liveConnected={liveStatus === 'connected'}
        onToggleLive={handleToggleLive}
        onQuickSend={handleSendMessage}
        onCloseOverlay={() => setFloatingOrbVisible(false)}
      />

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />
    </div>
  );
}
