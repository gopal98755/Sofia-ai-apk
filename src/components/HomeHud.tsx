import React, { useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Bell,
  BellOff,
  Camera,
  Cpu,
  ExternalLink,
  Eye,
  Flame,
  Flashlight,
  Home,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  Moon,
  Music,
  Pause,
  Phone,
  Play,
  Radio,
  Send,
  SkipForward,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { THEME_PALETTES } from '../services/deviceControlService';
import {
  AlarmItem,
  ChatMessage,
  DeviceDiagnostics,
  OrbState,
  OsControlState,
  PersonaMode,
  ProactiveAlert,
  SmartHomeDevice,
  ThemeReactorKey,
  VoiceId,
} from '../services/types';
import { VOICE_PROFILES } from '../services/voiceRouterService';
import { AiOrb } from './AiOrb';

interface HomeHudProps {
  themeKey: ThemeReactorKey;
  orbState: OrbState;
  personaMode: PersonaMode;
  roastMode: boolean;
  whisperMode: boolean;
  wakeWordEnabled: boolean;
  wakeWordStatus: 'off' | 'armed' | 'triggered' | 'unsupported';
  wakeWordDetail?: string;
  proactiveMode: boolean;
  proactiveAlert: ProactiveAlert | null;
  activeVoiceId: VoiceId;
  liveStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  liveError: string;
  isSpeakingText: boolean;
  autoSpeakReplies: boolean;
  silenceSeconds: number;
  vadHangoverMs: number;
  diagnostics: DeviceDiagnostics;
  osState: OsControlState;
  alarms: AlarmItem[];
  smartHomeDevices: SmartHomeDevice[];
  messages: ChatMessage[];
  sendingChat: boolean;
  onToggleLive: () => void;
  onStopSpeaking: () => void;
  onChangePersona: (mode: PersonaMode) => void;
  onToggleRoast: () => void;
  onToggleWhisper: () => void;
  onToggleWakeWord: () => void;
  onToggleProactive: () => void;
  onDismissProactive: () => void;
  onSpeakText: (text: string) => void;
  onChangeVoice: (id: VoiceId) => void;
  onToggleAutoSpeak: () => void;
  onChangeSilenceSeconds: (sec: number) => void;
  onChangeVadHangover: (ms: number) => void;
  onSendMessage: (text: string) => void;
  onNavigateLens: (subMode: 'camera' | 'screen') => void;
  onUpdateOs: (patch: Partial<OsControlState>) => void;
  onControlMedia: (action: 'play' | 'pause' | 'next') => void;
  onDismissAlarm: (id: string) => void;
  onToggleSmartHome: (id: string) => void;
}

const PERSONA_OPTIONS: Array<{ id: PersonaMode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'best_friend', label: 'Best Friend' },
  { id: 'gf', label: 'GF' },
  { id: 'wife', label: 'Wife' },
];

function buildActionLaunch(act: {
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}): { href: string; label: string; icon: 'link' | 'phone' | 'message' | 'music' } | null {
  if (act.name === 'openWebsite' && typeof act.args.url === 'string') {
    return {
      href: act.args.url,
      label: `Open ${String(act.args.label || 'Site')}`,
      icon: 'link',
    };
  }
  if (act.name === 'openApp') {
    const url = typeof act.result?.launchUrl === 'string' ? act.result.launchUrl : 'https://www.google.com';
    return {
      href: url,
      label: `Launch ${String(act.args.appName || 'App')}`,
      icon: 'link',
    };
  }
  if (act.name === 'makeCall' && act.args.contactOrNumber) {
    const target = String(act.args.contactOrNumber).replace(/[^+\d*#]/g, '');
    return {
      href: `tel:${target || ''}`,
      label: `Dial ${String(act.args.contactOrNumber)}`,
      icon: 'phone',
    };
  }
  if (act.name === 'sendMessage' && act.args.recipient) {
    const text = encodeURIComponent(String(act.args.text || ''));
    const channel = String(act.args.channel || 'whatsapp').toLowerCase();
    const cleanPhone = String(act.args.recipient).replace(/[^\d]/g, '');
    const href =
      channel === 'sms'
        ? `sms:${cleanPhone}?body=${text}`
        : cleanPhone
          ? `https://wa.me/${cleanPhone}?text=${text}`
          : `https://wa.me/?text=${text}`;
    return {
      href,
      label: `Send via ${channel === 'sms' ? 'SMS' : 'WhatsApp'}`,
      icon: 'message',
    };
  }
  if (act.name === 'playYouTubeOrMusic' && act.args.query) {
    const q = encodeURIComponent(String(act.args.query));
    const platform = String(act.args.platform || 'youtube').toLowerCase();
    const href =
      platform === 'spotify'
        ? `https://open.spotify.com/search/${q}`
        : `https://www.youtube.com/results?search_query=${q}`;
    return {
      href,
      label: `Play on ${platform === 'spotify' ? 'Spotify' : 'YouTube'}`,
      icon: 'music',
    };
  }
  return null;
}

export const HomeHud: React.FC<HomeHudProps> = ({
  themeKey,
  orbState,
  personaMode,
  roastMode,
  whisperMode,
  wakeWordEnabled,
  wakeWordStatus,
  wakeWordDetail,
  proactiveMode,
  proactiveAlert,
  activeVoiceId,
  liveStatus,
  liveError,
  isSpeakingText,
  autoSpeakReplies,
  silenceSeconds,
  vadHangoverMs,
  diagnostics,
  osState,
  alarms,
  smartHomeDevices,
  messages,
  sendingChat,
  onToggleLive,
  onStopSpeaking,
  onChangePersona,
  onToggleRoast,
  onToggleWhisper,
  onToggleWakeWord,
  onToggleProactive,
  onDismissProactive,
  onSpeakText,
  onChangeVoice,
  onToggleAutoSpeak,
  onChangeSilenceSeconds,
  onChangeVadHangover,
  onSendMessage,
  onNavigateLens,
  onUpdateOs,
  onControlMedia,
  onDismissAlarm,
  onToggleSmartHome,
}) => {
  const [inputText, setInputText] = useState('');
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const palette = THEME_PALETTES[themeKey];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || sendingChat) return;
    onSendMessage(inputText.trim());
    setInputText('');
    setTimeout(() => feedEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Holographic Orb, Diagnostics, OS & Smart Home Controls */}
      <div className="lg:col-span-5 flex flex-col gap-5 min-w-0">
        {/* Central Orb HUD Card */}
        <section className="relative rounded-2xl bg-[#0D111A] border border-white/10 p-5 sm:p-6 flex flex-col items-center text-center overflow-hidden">
          <div className="w-full flex items-center justify-between text-xs text-slate-400 mb-2 gap-2">
            <span className="truncate">
              {palette.label} · {palette.badgeText}
            </span>
            <span className="font-mono tabular-nums shrink-0 capitalize">
              State: {orbState}
            </span>
          </div>

          <AiOrb
            themeKey={themeKey}
            orbState={orbState}
            liveStatus={liveStatus}
            whisperMode={whisperMode}
            wakeWordArmed={wakeWordStatus === 'armed'}
            onClick={onToggleLive}
          />

          {liveError && (
            <p className="mt-2 text-xs text-rose-400 bg-rose-950/40 border border-rose-500/20 rounded-lg px-3 py-1.5">
              {liveError}
            </p>
          )}

          {wakeWordDetail && wakeWordStatus === 'unsupported' && (
            <p className="mt-2 text-xs text-amber-300 bg-amber-950/40 border border-amber-500/20 rounded-lg px-3 py-1.5">
              {wakeWordDetail}
            </p>
          )}

          {/* Primary Voice Controls */}
          <div className="mt-5 w-full flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onToggleLive}
              className="min-h-[44px] px-5 py-2.5 rounded-xl font-medium text-sm text-slate-950 flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: palette.primaryHex }}
            >
              {liveStatus === 'connected' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {liveStatus === 'connected' ? 'End Live Voice' : 'Start Live Voice'}
            </button>

            {isSpeakingText && (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="min-h-[44px] px-4 py-2.5 rounded-xl font-medium text-sm bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Interrupt
              </button>
            )}

            <button
              type="button"
              onClick={onToggleWakeWord}
              className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                wakeWordEnabled && wakeWordStatus === 'armed'
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'bg-[#131926] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {wakeWordEnabled && wakeWordStatus === 'armed' ? 'Hey Sofia: On' : 'Hey Sofia'}
            </button>

            <button
              type="button"
              onClick={onToggleWhisper}
              className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                whisperMode
                  ? 'bg-slate-700/60 border-slate-400/50 text-white'
                  : 'bg-[#131926] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Whisper
            </button>

            <button
              type="button"
              onClick={onToggleProactive}
              className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                proactiveMode
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-[#131926] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              Proactive {proactiveMode ? 'On' : 'Off'}
            </button>
          </div>

          {/* Quick-Toggle Controls: Mode, Voice, Lens */}
          <div className="mt-6 w-full pt-5 border-t border-white/8 flex flex-col gap-4 text-left">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-400">Persona Mode</span>
                <button
                  type="button"
                  onClick={onToggleRoast}
                  className={`text-xs font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    roastMode
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  Roast {roastMode ? 'On' : 'Off'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#07090E] border border-white/8">
                {PERSONA_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangePersona(opt.id)}
                    className={`min-h-[38px] px-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                      personaMode === opt.id
                        ? 'bg-white/12 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Voice Profile
                </label>
                <select
                  value={activeVoiceId}
                  onChange={(e) => onChangeVoice(e.target.value as VoiceId)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100 focus:outline-none focus:border-sky-400/60"
                >
                  {VOICE_PROFILES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.accentLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Live Lens & OCR
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateLens('camera')}
                    className="min-h-[42px] px-3 rounded-xl bg-[#131926] border border-white/10 hover:border-white/25 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateLens('screen')}
                    className="min-h-[42px] px-3 rounded-xl bg-[#131926] border border-white/10 hover:border-white/25 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    Screen
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Proactive Alert Banner */}
        {proactiveAlert && (
          <section className="rounded-2xl bg-[#101827] border border-sky-400/30 p-4 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 shrink-0" />
                <span>{proactiveAlert.title}</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{proactiveAlert.message}</p>
              <button
                type="button"
                onClick={() => onSpeakText(proactiveAlert.message)}
                className="text-[11px] font-medium text-sky-400 hover:underline cursor-pointer"
              >
                Speak Alert
              </button>
            </div>
            <button
              type="button"
              onClick={onDismissProactive}
              aria-label="Dismiss proactive alert"
              className="p-1.5 text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </section>
        )}

        {/* Compact Quick System Diagnostics Card */}
        <section className="rounded-2xl bg-[#0D111A] border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-100">Quick System Diagnostics</h2>
            <span className="text-xs text-slate-400">
              {diagnostics.online ? 'Online' : 'Offline'} · {diagnostics.networkType}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-[#07090E] border border-white/8">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>RAM Usage</span>
                <Activity className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <div className="text-lg font-mono font-semibold tabular-nums text-slate-100">
                {diagnostics.ramUsedPercent}%
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                {diagnostics.ramLabel}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#07090E] border border-white/8">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>CPU Load</span>
                <Cpu className="w-3.5 h-3.5 text-violet-400" />
              </div>
              <div className="text-lg font-mono font-semibold tabular-nums text-slate-100">
                {diagnostics.cpuLoadPercent}%
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                {diagnostics.cpuCores} Active Cores
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#07090E] border border-white/8">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>Battery Temp</span>
                <BatteryCharging className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="text-lg font-mono font-semibold tabular-nums text-slate-100">
                {diagnostics.batteryTempC}°C
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                {diagnostics.batteryLevel}% {diagnostics.batteryCharging ? 'Charging' : 'Battery'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#07090E] border border-white/8">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>Network Ping</span>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="text-lg font-mono font-semibold tabular-nums text-slate-100">
                {diagnostics.networkPingMs} ms
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                RTT Latency
              </div>
            </div>
          </div>
        </section>

        {/* Live OS Hardware, Smart Home & Media Controls */}
        <section className="rounded-2xl bg-[#0D111A] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">OS Hardware & Smart Home</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {alarms.length > 0 ? `${alarms.length} Alarm` : 'Ready'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onUpdateOs({ flashlight: !osState.flashlight })}
              className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                osState.flashlight
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-[#07090E] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <Flashlight className="w-3.5 h-3.5 shrink-0" />
              <span>Torch</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateOs({ dnd: !osState.dnd })}
              className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                osState.dnd
                  ? 'bg-rose-500/25 border-rose-400/50 text-rose-200'
                  : 'bg-[#07090E] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <BellOff className="w-3.5 h-3.5 shrink-0" />
              <span>DND</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateOs({ eyeComfort: !osState.eyeComfort })}
              className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                osState.eyeComfort
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-[#07090E] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Eye Care</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-3 text-xs">
              <Sun className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-400 w-16 shrink-0">Brightness</span>
              <input
                type="range"
                min={45}
                max={100}
                value={osState.brightness}
                onChange={(e) => onUpdateOs({ brightness: Number(e.target.value) })}
                className="flex-1 min-w-0 accent-sky-400 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-slate-300 w-9 text-right">
                {osState.brightness}%
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-400 w-16 shrink-0">Volume</span>
              <input
                type="range"
                min={0}
                max={100}
                value={osState.volume}
                onChange={(e) => onUpdateOs({ volume: Number(e.target.value) })}
                className="flex-1 min-w-0 accent-sky-400 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-slate-300 w-9 text-right">
                {osState.volume}%
              </span>
            </div>
          </div>

          {/* Smart Home Hooks */}
          <div className="pt-2 border-t border-white/8 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Home className="w-3.5 h-3.5 text-sky-400" />
                Smart Home Hooks
              </span>
              <span className="font-mono text-[11px]">
                {smartHomeDevices.filter((d) => d.on).length}/{smartHomeDevices.length} On
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {smartHomeDevices.map((dev) => (
                <button
                  key={dev.id}
                  type="button"
                  onClick={() => onToggleSmartHome(dev.id)}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    dev.on
                      ? 'bg-[#131926] border-sky-400/35 text-slate-100'
                      : 'bg-[#07090E] border-white/8 text-slate-400 hover:border-white/20'
                  }`}
                >
                  <div className="text-xs font-medium truncate">{dev.name}</div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                    {dev.on ? `On · ${dev.valueLabel}` : 'Off'}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Built-in Ambient Media Controller */}
          <div className="p-3 rounded-xl bg-[#07090E] border border-white/8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Music className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-200 truncate">
                  {osState.mediaTrackName}
                </div>
                <div className="text-[11px] text-slate-500">
                  {osState.mediaPlaying ? 'Playing Ambient Audio' : 'Media Paused'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onControlMedia(osState.mediaPlaying ? 'pause' : 'play')}
                aria-label={osState.mediaPlaying ? 'Pause ambient audio' : 'Play ambient audio'}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/18 flex items-center justify-center text-white cursor-pointer"
              >
                {osState.mediaPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => onControlMedia('next')}
                aria-label="Next ambient track"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/18 flex items-center justify-center text-white cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {alarms.length > 0 && (
            <div className="space-y-1.5">
              {alarms.map((al) => (
                <div
                  key={al.id}
                  className="px-3 py-2 rounded-lg bg-[#07090E] border border-white/10 flex items-center justify-between text-xs"
                >
                  <span className={al.ringing ? 'text-amber-300 font-semibold' : 'text-slate-300'}>
                    {al.label} · {al.ringing ? 'Ringing!' : new Date(al.triggerAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDismissAlarm(al.id)}
                    className="text-sky-400 hover:underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Conversational Intelligence Feed & Quick Prompts */}
      <section className="lg:col-span-7 rounded-2xl bg-[#0D111A] border border-white/10 flex flex-col min-h-[460px] h-[560px] lg:h-[820px] min-w-0">
        <div className="px-4 sm:px-5 py-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-100">Conversational Core</h2>
            <p className="text-xs text-slate-400 truncate">
              Banglish · Bengali · Hindi · English · Long-Term Memory Linked
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <label className="flex items-center gap-1.5 text-xs text-slate-400">
              <span>VAD Pause</span>
              <select
                value={vadHangoverMs}
                onChange={(e) => onChangeVadHangover(Number(e.target.value))}
                className="px-2 py-1 rounded-lg bg-[#07090E] border border-white/10 text-xs text-slate-200 font-mono"
              >
                <option value={700}>0.7s</option>
                <option value={1100}>1.1s</option>
                <option value={1600}>1.6s</option>
                <option value={2200}>2.2s</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-xs text-slate-400">
              <span>Check-in</span>
              <select
                value={silenceSeconds}
                onChange={(e) => onChangeSilenceSeconds(Number(e.target.value))}
                className="px-2 py-1 rounded-lg bg-[#07090E] border border-white/10 text-xs text-slate-200 font-mono"
              >
                <option value={10}>10s</option>
                <option value={15}>15s</option>
                <option value={30}>30s</option>
                <option value={60}>60s</option>
              </select>
            </label>

            <button
              type="button"
              onClick={onToggleAutoSpeak}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                autoSpeakReplies
                  ? 'bg-white/10 border-white/20 text-white'
                  : 'bg-transparent border-white/10 text-slate-400'
              }`}
            >
              {autoSpeakReplies ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              Voice {autoSpeakReplies ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-white/10 text-slate-100 border border-white/12'
                    : 'bg-[#131926] text-slate-100 border border-white/8'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                {/* Executed Tool Actions + Clickable App / Dialer / Message / Music Intents */}
                {msg.actions && msg.actions.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-white/8 space-y-1.5">
                    {msg.actions.map((act, idx) => {
                      const launch = buildActionLaunch(act);
                      return (
                        <div key={idx} className="text-xs font-mono text-sky-300 flex flex-wrap items-center gap-2">
                          <span>Executed {act.name}</span>
                          {launch && (
                            <a
                              href={launch.href}
                              target={launch.href.startsWith('http') ? '_blank' : undefined}
                              rel={launch.href.startsWith('http') ? 'noreferrer' : undefined}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500/20 text-sky-200 hover:bg-sky-500/30 font-sans font-medium"
                            >
                              {launch.icon === 'phone' ? (
                                <Phone className="w-3 h-3" />
                              ) : launch.icon === 'message' ? (
                                <MessageSquare className="w-3 h-3" />
                              ) : launch.icon === 'music' ? (
                                <Music className="w-3 h-3" />
                              ) : (
                                <ExternalLink className="w-3 h-3" />
                              )}
                              {launch.label}
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Grounded Web Citations */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-white/8 flex flex-wrap gap-3">
                    {msg.sources.slice(0, 3).map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-sky-400 hover:underline truncate max-w-[220px]"
                      >
                        {src.title || src.url}
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-1 px-1 text-[11px] text-slate-500 flex items-center gap-2 tabular-nums flex-wrap">
                <span>{msg.role === 'user' ? 'You' : 'Sofia'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {new Date(msg.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                {msg.modelUsed && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{msg.modelUsed}</span>
                  </>
                )}
                {msg.detectedMood && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Mood: {msg.detectedMood}</span>
                  </>
                )}
              </div>
            </div>
          ))}
          {sendingChat && (
            <div className="flex items-start">
              <div className="rounded-2xl px-4 py-3 bg-[#131926] border border-white/8 text-sm text-slate-400">
                Sofia is thinking…
              </div>
            </div>
          )}
          <div ref={feedEndRef} />
        </div>

        {/* Quick Command Starters */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-white/8 flex items-center gap-2 overflow-x-auto">
          {[
            'Turn off Studio Desk Lights',
            'Remember my name is Rahat and I love Banglish',
            'Play Arjit Singh songs on YouTube',
            'Latest weather in Dhaka today',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSendMessage(prompt)}
              className="px-3 py-1.5 rounded-lg bg-[#07090E] border border-white/10 hover:border-white/25 text-xs text-slate-300 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input Composer */}
        <form onSubmit={handleSubmit} className="p-3 sm:p-4 border-t border-white/8 flex items-center gap-2.5">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Talk to Sofia in Banglish, Bengali, Hindi, or English…"
            className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
          />
          <button
            type="submit"
            disabled={sendingChat || !inputText.trim()}
            className="min-h-[44px] px-4 sm:px-5 rounded-xl font-medium text-sm text-slate-950 disabled:opacity-40 flex items-center gap-2 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: palette.primaryHex }}
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>
    </div>
  );
};
